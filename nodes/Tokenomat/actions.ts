import type {
	IBinaryKeyData,
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError, sleep } from 'n8n-workflow';

import { DEFAULT_TRANSCRIPTION_MODEL } from './descriptions/audio';
import { CUSTOM_VOICE, ELEVEN_SPEECH_MODEL, GEMINI_SPEECH_MODEL } from './descriptions/speech';
import { describeApiResponse, httpStatusOf, toNodeError } from './shared/errors';
import { compareModels } from './shared/models';
import { CREDENTIAL_NAME, getApiUrls, tokenomatApiRequest, USER_AGENT } from './shared/transport';

/** The media API returns at most this many generations per page. */
const GENERATIONS_PAGE_SIZE = 50;

const POLL_INTERVAL_MS = 4000;

/**
 * The media API allows 10 image and speech generations a minute per account and answers 429 above it, before
 * anything is held. The node waits and sends the request again, so a list of items does not fail on the eleventh.
 */
const RATE_LIMIT_WAIT_MS = 20_000;
const RATE_LIMIT_RETRIES = 3;

/** Reading a started generation or its file survives this many failed attempts in a row (network, 5xx, 429). */
const READ_RETRIES = 3;

const FILE_EXTENSIONS: Record<string, string> = {
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/webp': 'webp',
	'audio/wav': 'wav',
	'audio/mpeg': 'mp3',
	'video/mp4': 'mp4',
};

function isObject(value: unknown): value is IDataObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmpty(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/**
 * A generation as the node returns it: the answer of the media API without `next_step`
 * (an instruction for chat agents), plus `url` with the link to the first file.
 */
function toGenerationJson(generation: IDataObject): IDataObject {
	const rest: IDataObject = { ...generation };
	delete rest.next_step;
	const files = Array.isArray(rest.files) ? (rest.files as IDataObject[]) : [];
	const url = nonEmpty(files[0]?.url);
	return url ? { ...rest, url } : rest;
}

function isTransient(error: unknown): boolean {
	const status = httpStatusOf(error);
	return status === undefined || status === 429 || status >= 500;
}

/**
 * The idempotency key the node sends when the user has not set one: the execution, the node, the run and the item.
 * n8n retries a failed node (Retry On Fail) within the same run, so the retry gets the same key, and Tokenomat returns
 * the generation that was already started instead of charging for a second one. A new execution gets a new key.
 */
function automaticIdempotencyKey(context: IExecuteFunctions, itemIndex: number): string | undefined {
	try {
		const executionId = nonEmpty(context.getExecutionId());
		if (!executionId) return undefined;
		const runIndex = Number(context.evaluateExpression('{{ $runIndex }}', itemIndex)) || 0;
		return `n8n:${executionId}:${context.getNode().id}:${runIndex}:${itemIndex}`;
	} catch {
		return undefined;
	}
}

/** Starts an image or speech generation. Waits out 429 and replaces a replayed failed generation with a new one. */
async function startGeneration(
	context: IExecuteFunctions,
	path: '/image' | '/speech',
	body: IDataObject,
	itemIndex: number,
	idempotencyKey: string | undefined,
): Promise<IDataObject> {
	const automaticKey = idempotencyKey ? undefined : automaticIdempotencyKey(context, itemIndex);
	const send = async (key: string | undefined): Promise<IDataObject> => {
		for (let attempt = 0; ; attempt++) {
			try {
				return await tokenomatApiRequest(
					context,
					'media',
					'POST',
					path,
					key ? { ...body, idempotency_key: key } : body,
				);
			} catch (error) {
				if (httpStatusOf(error) !== 429 || attempt >= RATE_LIMIT_RETRIES) {
					throw toNodeError(context.getNode(), error, itemIndex);
				}
				await sleep(RATE_LIMIT_WAIT_MS);
			}
		}
	};
	const generation = await send(idempotencyKey ?? automaticKey);
	// A retry got the generation of the first attempt, and that one failed: nothing was charged for it, so start anew.
	if (automaticKey && generation.deduplicated === true && generation.status === 'failed') {
		return await send(`${automaticKey}:${Date.now().toString(36)}`);
	}
	return generation;
}

async function readGeneration(
	context: IExecuteFunctions,
	jobId: string,
	itemIndex: number,
): Promise<IDataObject> {
	for (let attempt = 0; ; attempt++) {
		try {
			return await tokenomatApiRequest(
				context,
				'media',
				'GET',
				`/generations/${encodeURIComponent(jobId)}`,
			);
		} catch (error) {
			if (!isTransient(error) || attempt >= READ_RETRIES) {
				throw toNodeError(context.getNode(), error, itemIndex);
			}
			await sleep(POLL_INTERVAL_MS * (attempt + 1));
		}
	}
}

/**
 * An error after the generation was started: the item keeps the job ID in the error, so the paid result is not lost
 * when a later step fails.
 */
function startedGenerationError(
	context: IExecuteFunctions,
	error: unknown,
	jobId: string,
	itemIndex: number,
): Error {
	const nodeError = toNodeError(context.getNode(), error, itemIndex);
	const hint =
		`The generation ${jobId} was started. Read its result with Generation > Get. ` +
		'With Retry On Fail, the retry returns the same generation without a new charge.';
	nodeError.description = [hint, nodeError.description].filter((part) => part).join(' ');
	return nodeError;
}

/** A generation that Tokenomat could not complete: nothing was charged, the reason is in the answer. */
function generationRejected(
	context: IExecuteFunctions,
	generation: IDataObject,
	itemIndex: number,
): NodeApiError {
	const described = describeApiResponse(generation);
	return new NodeApiError(context.getNode(), generation as JsonObject, {
		itemIndex,
		message: described?.message ?? 'Tokenomat could not complete the generation',
		description: described?.description,
	});
}

async function downloadFirstFile(
	context: IExecuteFunctions,
	generation: IDataObject,
	binaryPropertyName: string,
	itemIndex: number,
): Promise<IBinaryKeyData> {
	const files = Array.isArray(generation.files) ? (generation.files as IDataObject[]) : [];
	const file = files[0];
	const link = nonEmpty(file?.url);
	if (!file || !link) {
		throw new NodeOperationError(
			context.getNode(),
			'The generation has no file to download',
			{
				itemIndex,
				description:
					"Files are kept for 30 days. Turn off the download option to return the generation's data without a file.",
			},
		);
	}
	const { mediaUrl } = await getApiUrls(context);
	let data: ArrayBuffer | undefined;
	for (let attempt = 0; data === undefined; attempt++) {
		try {
			data = (await context.helpers.httpRequest({
				method: 'GET',
				url: new URL(link, mediaUrl).toString(),
				headers: { 'User-Agent': USER_AGENT },
				encoding: 'arraybuffer',
				json: false,
			})) as ArrayBuffer;
		} catch (error) {
			if (!isTransient(error) || attempt >= READ_RETRIES) {
				throw toNodeError(context.getNode(), error, itemIndex);
			}
			await sleep(POLL_INTERVAL_MS * (attempt + 1));
		}
	}
	const mimeType = nonEmpty(file.mime_type) ?? 'application/octet-stream';
	const extension = FILE_EXTENSIONS[mimeType] ?? 'bin';
	const fileName = `${nonEmpty(generation.job_id) ?? 'tokenomat'}.${extension}`;
	return {
		[binaryPropertyName]: await context.helpers.prepareBinaryData(
			Buffer.from(data),
			fileName,
			mimeType,
		),
	};
}

function messageText(content: unknown): string {
	if (typeof content === 'string') return content;
	if (Array.isArray(content)) {
		return content
			.map((part) => (isObject(part) && typeof part.text === 'string' ? part.text : ''))
			.join('');
	}
	return '';
}

/** Token counters of a completion, the same set for every model. */
function simplifyUsage(usage: unknown): IDataObject | null {
	if (!isObject(usage)) return null;
	const result: IDataObject = {};
	for (const key of ['prompt_tokens', 'completion_tokens', 'total_tokens']) {
		if (typeof usage[key] === 'number') result[key] = usage[key];
	}
	const prompt = usage.prompt_tokens_details;
	if (isObject(prompt) && typeof prompt.cached_tokens === 'number') {
		result.cached_tokens = prompt.cached_tokens;
	}
	const completion = usage.completion_tokens_details;
	if (isObject(completion) && typeof completion.reasoning_tokens === 'number') {
		result.reasoning_tokens = completion.reasoning_tokens;
	}
	return result;
}

export async function messageModel(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const model = this.getNodeParameter('model', itemIndex, '', { extractValue: true }) as string;
	const messages = (this.getNodeParameter('messages.values', itemIndex, []) as IDataObject[])
		.map((message) => ({
			role: nonEmpty(message.role) ?? 'user',
			content: typeof message.content === 'string' ? message.content : '',
		}))
		.filter((message) => message.content.trim() !== '');
	if (!nonEmpty(model)) {
		throw new NodeOperationError(this.getNode(), "Choose a model in 'Model'", { itemIndex });
	}
	if (messages.length === 0) {
		throw new NodeOperationError(this.getNode(), "Add a message with text in 'Messages'", {
			itemIndex,
		});
	}
	const simplify = this.getNodeParameter('simplify', itemIndex, true) as boolean;
	const options = this.getNodeParameter('options', itemIndex, {}) as {
		maxTokens?: number;
		temperature?: number;
		topP?: number;
	};

	const body: IDataObject = { model, messages };
	if (options.maxTokens !== undefined) {
		// GPT models take the output limit as `max_completion_tokens`, the other models as `max_tokens`.
		body[model.toLowerCase().startsWith('gpt-') ? 'max_completion_tokens' : 'max_tokens'] =
			options.maxTokens;
	}
	if (options.temperature !== undefined) body.temperature = options.temperature;
	if (options.topP !== undefined) body.top_p = options.topP;

	const response = await tokenomatApiRequest(this, 'gateway', 'POST', '/chat/completions', body);
	if (!simplify) return [{ json: response, pairedItem: { item: itemIndex } }];

	const choices = Array.isArray(response.choices) ? (response.choices as IDataObject[]) : [];
	const choice = choices[0] ?? {};
	const message = isObject(choice.message) ? choice.message : {};
	return [
		{
			json: {
				content: messageText(message.content),
				role: message.role ?? 'assistant',
				finish_reason: choice.finish_reason ?? null,
				model: response.model ?? model,
				id: response.id ?? null,
				usage: simplifyUsage(response.usage),
			},
			pairedItem: { item: itemIndex },
		},
	];
}

export async function getModels(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const returnAll = this.getNodeParameter('returnAll', itemIndex, true) as boolean;
	const response = await tokenomatApiRequest(this, 'gateway', 'GET', '/models');
	let models = Array.isArray(response.data) ? (response.data as IDataObject[]) : [];
	models = [...models].sort((a, b) => compareModels(String(a.id ?? ''), String(b.id ?? '')));
	if (!returnAll) {
		models = models.slice(0, this.getNodeParameter('limit', itemIndex, 50) as number);
	}
	return models.map((model) => ({ json: model, pairedItem: { item: itemIndex } }));
}

export async function generateImage(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const options = this.getNodeParameter('options', itemIndex, {}) as {
		idempotencyKey?: string;
		maxWaitSeconds?: number;
		negativePrompt?: string;
		outputFormat?: string;
		referenceImages?: string[] | string;
		seed?: number;
	};
	const body: IDataObject = {
		prompt: this.getNodeParameter('prompt', itemIndex) as string,
		model: this.getNodeParameter('imageModel', itemIndex) as string,
		aspect_ratio: this.getNodeParameter('aspectRatio', itemIndex) as string,
		resolution: this.getNodeParameter('resolution', itemIndex) as string,
	};
	if (nonEmpty(options.negativePrompt)) body.negative_prompt = options.negativePrompt;
	if (nonEmpty(options.outputFormat)) body.output_format = options.outputFormat;
	if (options.seed !== undefined) body.seed = options.seed;
	const references = (
		Array.isArray(options.referenceImages) ? options.referenceImages : [options.referenceImages]
	).filter((reference): reference is string => nonEmpty(reference) !== undefined);
	if (references.length > 0) body.reference_images = references;

	let generation = await startGeneration(
		this,
		'/image',
		body,
		itemIndex,
		nonEmpty(options.idempotencyKey),
	);
	const jobId = nonEmpty(generation.job_id);
	const waitForCompletion = this.getNodeParameter('waitForCompletion', itemIndex, true) as boolean;
	if (!waitForCompletion || !jobId) {
		return [{ json: toGenerationJson(generation), pairedItem: { item: itemIndex } }];
	}

	try {
		const deadline = Date.now() + (options.maxWaitSeconds ?? 180) * 1000;
		while (generation.status === 'processing' && Date.now() < deadline) {
			await sleep(POLL_INTERVAL_MS);
			generation = await readGeneration(this, jobId, itemIndex);
		}
	} catch (error) {
		throw startedGenerationError(this, error, jobId, itemIndex);
	}
	if (generation.status === 'failed') throw generationRejected(this, generation, itemIndex);

	const json = toGenerationJson(generation);
	// Still processing after the wait: the item carries the job ID for Generation > Get.
	if (generation.status !== 'completed') return [{ json, pairedItem: { item: itemIndex } }];

	if (!(this.getNodeParameter('download', itemIndex, true) as boolean)) {
		return [{ json, pairedItem: { item: itemIndex } }];
	}
	const binaryPropertyName = this.getNodeParameter('binaryPropertyName', itemIndex, 'data') as string;
	try {
		const binary = await downloadFirstFile(this, generation, binaryPropertyName, itemIndex);
		return [{ json, binary, pairedItem: { item: itemIndex } }];
	} catch (error) {
		throw startedGenerationError(this, error, jobId, itemIndex);
	}
}

export async function generateSpeech(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const options = this.getNodeParameter('options', itemIndex, {}) as {
		idempotencyKey?: string;
		languageCode?: string;
		style?: string;
	};
	const model = this.getNodeParameter('speechModel', itemIndex, GEMINI_SPEECH_MODEL) as string;
	const body: IDataObject = { model, text: this.getNodeParameter('text', itemIndex) as string };
	if (model === ELEVEN_SPEECH_MODEL) {
		// Eleven v4 Turbo takes an ElevenLabs voice ID and has no style or language settings.
		const listed = this.getNodeParameter('elevenVoice', itemIndex) as string;
		const voice =
			listed === CUSTOM_VOICE
				? nonEmpty(this.getNodeParameter('elevenVoiceId', itemIndex, '') as string)
				: listed;
		if (!voice || !/^[A-Za-z0-9]{20}$/.test(voice)) {
			throw new NodeOperationError(
				this.getNode(),
				"Enter an ElevenLabs voice ID of 20 letters and digits in 'Custom Voice ID'",
				{ itemIndex },
			);
		}
		body.voice = voice;
	} else {
		body.voice = this.getNodeParameter('voice', itemIndex) as string;
		if (nonEmpty(options.style)) body.style = options.style;
		if (nonEmpty(options.languageCode)) body.language_code = options.languageCode;
	}

	const generation = await startGeneration(
		this,
		'/speech',
		body,
		itemIndex,
		nonEmpty(options.idempotencyKey),
	);
	if (generation.status === 'failed') throw generationRejected(this, generation, itemIndex);

	const json = toGenerationJson(generation);
	const download = this.getNodeParameter('download', itemIndex, true) as boolean;
	if (!download || generation.status !== 'completed') {
		return [{ json, pairedItem: { item: itemIndex } }];
	}
	const binaryPropertyName = this.getNodeParameter('binaryPropertyName', itemIndex, 'data') as string;
	try {
		const binary = await downloadFirstFile(this, generation, binaryPropertyName, itemIndex);
		return [{ json, binary, pairedItem: { item: itemIndex } }];
	} catch (error) {
		throw startedGenerationError(this, error, nonEmpty(generation.job_id) ?? 'unknown', itemIndex);
	}
}

export async function getGeneration(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const jobId = this.getNodeParameter('jobId', itemIndex) as string;
	const generation = await readGeneration(this, jobId.trim(), itemIndex);
	const json = toGenerationJson(generation);
	const download = this.getNodeParameter('download', itemIndex, false) as boolean;
	if (!download || generation.status !== 'completed') {
		return [{ json, pairedItem: { item: itemIndex } }];
	}
	const binaryPropertyName = this.getNodeParameter('binaryPropertyName', itemIndex, 'data') as string;
	const binary = await downloadFirstFile(this, generation, binaryPropertyName, itemIndex);
	return [{ json, binary, pairedItem: { item: itemIndex } }];
}

export async function getGenerations(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const returnAll = this.getNodeParameter('returnAll', itemIndex, false) as boolean;
	const limit = returnAll ? Infinity : (this.getNodeParameter('limit', itemIndex, 50) as number);
	const filters = this.getNodeParameter('filters', itemIndex, {}) as {
		before?: string;
		status?: string;
		type?: string;
	};

	const generations: IDataObject[] = [];
	let before: string | undefined;
	if (nonEmpty(filters.before)) {
		const date = new Date(filters.before as string);
		if (Number.isNaN(date.getTime())) {
			throw new NodeOperationError(this.getNode(), "Enter a valid date in 'Created Before'", {
				itemIndex,
			});
		}
		before = date.toISOString();
	}
	while (generations.length < limit) {
		const qs: IDataObject = {
			limit: Math.min(GENERATIONS_PAGE_SIZE, limit - generations.length),
		};
		if (nonEmpty(filters.type)) qs.type = filters.type;
		if (nonEmpty(filters.status)) qs.status = filters.status;
		if (before) qs.before = before;

		const page = await tokenomatApiRequest(this, 'media', 'GET', '/generations', undefined, qs);
		const rows = Array.isArray(page.generations) ? (page.generations as IDataObject[]) : [];
		generations.push(...rows);
		before = nonEmpty(page.next_before);
		if (rows.length === 0 || !before) break;
	}
	return generations.map((generation) => ({
		json: toGenerationJson(generation),
		pairedItem: { item: itemIndex },
	}));
}

/** A multipart/form-data body built by hand: the node has no runtime dependencies. */
function multipartBody(
	fields: Record<string, string>,
	file: { field: string; fileName: string; mimeType: string; data: Buffer },
): { body: Buffer; contentType: string } {
	const boundary = `----tokenomat${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
	const quote = (value: string) => value.replace(/["\r\n]/g, '_');
	const parts: Buffer[] = [];
	for (const [name, value] of Object.entries(fields)) {
		parts.push(
			Buffer.from(
				`--${boundary}\r\nContent-Disposition: form-data; name="${quote(name)}"\r\n\r\n${value}\r\n`,
				'utf8',
			),
		);
	}
	parts.push(
		Buffer.from(
			`--${boundary}\r\nContent-Disposition: form-data; name="${quote(file.field)}"; filename="${quote(file.fileName)}"\r\n` +
				`Content-Type: ${file.mimeType}\r\n\r\n`,
			'utf8',
		),
		file.data,
		Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'),
	);
	return { body: Buffer.concat(parts), contentType: `multipart/form-data; boundary=${boundary}` };
}

/**
 * Audio → Transcribe: the OpenAI-compatible `POST /audio/transcriptions` of the gateway with the file from a binary
 * field. Billed by the length of the audio, like other requests to the gateway.
 */
export async function transcribeAudio(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const binaryPropertyName = this.getNodeParameter('binaryPropertyName', itemIndex, 'data') as string;
	const model =
		nonEmpty(this.getNodeParameter('transcriptionModel', itemIndex, '') as string) ??
		DEFAULT_TRANSCRIPTION_MODEL;
	const options = this.getNodeParameter('options', itemIndex, {}) as {
		language?: string;
		responseFormat?: string;
	};
	const responseFormat = nonEmpty(options.responseFormat) ?? 'json';

	const binary = this.helpers.assertBinaryData(itemIndex, binaryPropertyName);
	const data = await this.helpers.getBinaryDataBuffer(itemIndex, binaryPropertyName);
	const fields: Record<string, string> = { model, response_format: responseFormat };
	if (nonEmpty(options.language)) fields.language = options.language!.trim();
	const extension = nonEmpty(binary.fileExtension);
	const { body, contentType } = multipartBody(fields, {
		field: 'file',
		fileName: nonEmpty(binary.fileName) ?? `audio${extension ? `.${extension}` : ''}`,
		mimeType: nonEmpty(binary.mimeType) ?? 'application/octet-stream',
		data,
	});

	const { baseUrl } = await getApiUrls(this);
	let response: unknown;
	try {
		response = await this.helpers.httpRequestWithAuthentication.call(this, CREDENTIAL_NAME, {
			method: 'POST',
			url: `${baseUrl}/audio/transcriptions`,
			headers: { Accept: 'application/json, text/plain', 'Content-Type': contentType, 'User-Agent': USER_AGENT },
			body,
			json: false,
		});
	} catch (error) {
		throw toNodeError(this.getNode(), error, itemIndex);
	}

	let json: IDataObject;
	if (isObject(response)) {
		json = response;
	} else {
		const text = Buffer.isBuffer(response) ? response.toString('utf8') : String(response ?? '');
		let parsed: unknown;
		if (responseFormat === 'json' || responseFormat === 'verbose_json') {
			try {
				parsed = JSON.parse(text);
			} catch {
				parsed = undefined;
			}
		}
		json = isObject(parsed) ? parsed : { text };
	}
	return [{ json: { ...json, model: json.model ?? model }, pairedItem: { item: itemIndex } }];
}
