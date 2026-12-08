import type { IDataObject, INode, JsonObject } from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

function isObject(value: unknown): value is IDataObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

function parseBody(value: unknown): IDataObject | undefined {
	if (isObject(value)) return value;
	if (typeof value === 'string' && value.trim().startsWith('{')) {
		try {
			const parsed: unknown = JSON.parse(value);
			return isObject(parsed) ? parsed : undefined;
		} catch {
			return undefined;
		}
	}
	return undefined;
}

/** The JSON body of a rejected request, wherever the HTTP helper of this n8n version keeps it. */
function responseBody(error: unknown): IDataObject | undefined {
	if (!isObject(error)) return undefined;
	const candidates: unknown[] = [];
	for (const holder of [error, error.cause, error.context]) {
		if (!isObject(holder)) continue;
		const response = holder.response;
		if (isObject(response)) candidates.push(response.data, response.body);
		candidates.push(holder.data, holder.body);
	}
	candidates.push(error.description);
	for (const candidate of candidates) {
		const body = parseBody(candidate);
		if (body && (body.error !== undefined || body.error_code !== undefined || body.message !== undefined)) {
			return body;
		}
	}
	return undefined;
}

/** The HTTP status of a failed request, wherever the HTTP helper of this n8n version keeps it. */
export function httpStatusOf(error: unknown): number | undefined {
	if (!isObject(error)) return undefined;
	for (const holder of [error, error.cause, error.context]) {
		if (!isObject(holder)) continue;
		const response = isObject(holder.response) ? holder.response : {};
		for (const value of [holder.httpCode, holder.status, holder.statusCode, response.status, response.statusCode]) {
			const status = Number(value);
			if (Number.isInteger(status) && status >= 100 && status < 600) return status;
		}
	}
	return undefined;
}

/**
 * Hints of the media API that name tools of the Tokenomat MCP server. They help chat agents, not n8n users, so the
 * node leaves them out of its errors.
 */
const MCP_TOOL_HINT =
	/\b(generate_image|generate_video|generate_speech|edit_image|edit_video|get_generation|list_generations|list_models|get_account|confirm_cost|top_up|delete_generation)\b/;

/**
 * What Tokenomat answered, in its own words. The gateway answers `{ error: { message, type, code } }`,
 * the media API answers `{ error_code, message, next_step }`.
 */
export function describeApiResponse(
	body: IDataObject | undefined,
): { message: string; description?: string } | undefined {
	if (!body) return undefined;
	if (isObject(body.error)) {
		const message = text(body.error.message);
		if (!message) return undefined;
		const code = text(body.error.code) ?? text(body.error.type);
		return { message, description: code ? `Tokenomat code: ${code}` : undefined };
	}
	const message = text(body.message);
	if (!message) return undefined;
	const code = text(body.error_code);
	const hint = text(body.next_step);
	const nextStep = hint && !MCP_TOOL_HINT.test(hint) ? hint : undefined;
	const description = [nextStep, code ? `Tokenomat code: ${code}` : undefined]
		.filter((part) => part !== undefined)
		.join(' ');
	return { message, description: description || undefined };
}

/** A rejected request as an n8n error that shows the answer of Tokenomat instead of a bare status code. */
export function toNodeError(node: INode, error: unknown, itemIndex: number): NodeApiError | NodeOperationError {
	if (error instanceof NodeOperationError) {
		error.context.itemIndex ??= itemIndex;
		return error;
	}
	const described = describeApiResponse(responseBody(error));
	if (error instanceof NodeApiError) {
		if (described) {
			error.message = described.message;
			error.description = described.description ?? error.description;
		}
		error.context.itemIndex ??= itemIndex;
		return error;
	}
	return new NodeApiError(node, (isObject(error) ? error : { message: String(error) }) as JsonObject, {
		itemIndex,
		...(described ?? {}),
	});
}
