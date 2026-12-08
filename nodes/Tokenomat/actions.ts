import type {
	IBinaryKeyData,
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError, sleep } from 'n8n-workflow';

import { describeApiResponse } from './shared/errors';
import { getApiUrls, tokenomatApiRequest, USER_AGENT } from './shared/transport';

/** The media API returns at most this many generations per page. */
const GENERATIONS_PAGE_SIZE = 50;

const POLL_INTERVAL_MS = 4000;

const FILE_EXTENSIONS: Record<string, string> = {
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/webp': 'webp',
	'audio/wav': 'wav',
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
	const data = (await context.helpers.httpRequest({
		method: 'GET',
		url: new URL(link, mediaUrl).toString(),
		headers: { 'User-Agent': USER_AGENT },
		encoding: 'arraybuffer',
		json: false,
	})) as ArrayBuffer;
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
	if (nonEmpty(options.idempotencyKey)) body.idempotency_key = options.idempotencyKey;
	const references = (
		Array.isArray(options.referenceImages) ? options.referenceImages : [options.referenceImages]
	).filter((reference): reference is string => nonEmpty(reference) !== undefined);
	if (references.length > 0) body.reference_images = references;

	let generation = await tokenomatApiRequest(this, 'media', 'POST', '/image', body);
	const jobId = nonEmpty(generation.job_id);
	const waitForCompletion = this.getNodeParameter('waitForCompletion', itemIndex, true) as boolean;
	if (!waitForCompletion || !jobId) {
		return [{ json: toGenerationJson(generation), pairedItem: { item: itemIndex } }];
	}

	const deadline = Date.now() + (options.maxWaitSeconds ?? 180) * 1000;
	while (generation.status === 'processing' && Date.now() < deadline) {
		await sleep(POLL_INTERVAL_MS);
		generation = await tokenomatApiRequest(
			this,
			'media',
			'GET',
			`/generations/${encodeURIComponent(jobId)}`,
		);
	}
	if (generation.status === 'failed') throw generationRejected(this, generation, itemIndex);

	const json = toGenerationJson(generation);
	// Still processing after the wait: the item carries the job ID for Generation > Get.
	if (generation.status !== 'completed') return [{ json, pairedItem: { item: itemIndex } }];

	if (!(this.getNodeParameter('download', itemIndex, true) as boolean)) {
		return [{ json, pairedItem: { item: itemIndex } }];
	}
	const binaryPropertyName = this.getNodeParameter('binaryPropertyName', itemIndex, 'data') as string;
	const binary = await downloadFirstFile(this, generation, binaryPropertyName, itemIndex);
	return [{ json, binary, pairedItem: { item: itemIndex } }];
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
	const body: IDataObject = {
		text: this.getNodeParameter('text', itemIndex) as string,
		voice: this.getNodeParameter('voice', itemIndex) as string,
	};
	if (nonEmpty(options.style)) body.style = options.style;
	if (nonEmpty(options.languageCode)) body.language_code = options.languageCode;
	if (nonEmpty(options.idempotencyKey)) body.idempotency_key = options.idempotencyKey;

	const generation = await tokenomatApiRequest(this, 'media', 'POST', '/speech', body);
	if (generation.status === 'failed') throw generationRejected(this, generation, itemIndex);

	const json = toGenerationJson(generation);
	const download = this.getNodeParameter('download', itemIndex, true) as boolean;
	if (!download || generation.status !== 'completed') {
		return [{ json, pairedItem: { item: itemIndex } }];
	}
	const binaryPropertyName = this.getNodeParameter('binaryPropertyName', itemIndex, 'data') as string;
	const binary = await downloadFirstFile(this, generation, binaryPropertyName, itemIndex);
	return [{ json, binary, pairedItem: { item: itemIndex } }];
}

export async function getGeneration(
	this: IExecuteFunctions,
	itemIndex: number,
): Promise<INodeExecutionData[]> {
	const jobId = this.getNodeParameter('jobId', itemIndex) as string;
	const generation = await tokenomatApiRequest(
		this,
		'media',
		'GET',
		`/generations/${encodeURIComponent(jobId.trim())}`,
	);
	return [{ json: toGenerationJson(generation), pairedItem: { item: itemIndex } }];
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
	return generations.map((generation) => ({ json: generation, pairedItem: { item: itemIndex } }));
}
