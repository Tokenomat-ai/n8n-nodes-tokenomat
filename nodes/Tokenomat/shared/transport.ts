import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	ISupplyDataFunctions,
} from 'n8n-workflow';

export const CREDENTIAL_NAME = 'tokenomatApi';

export const DEFAULT_BASE_URL = 'https://api.tokenomat.ai/v1';

export const DEFAULT_MEDIA_URL = 'https://tokenomat.ai/api/media';

/** Lets the gateway attribute requests to n8n in the account's usage statistics. */
export const USER_AGENT = 'n8n n8n-nodes-tokenomat';

export type TokenomatApi = 'gateway' | 'media';

type RequestContext = IExecuteFunctions | ILoadOptionsFunctions | ISupplyDataFunctions;

export function trimUrl(value: unknown, fallback: string): string {
	const url = typeof value === 'string' && value.trim() ? value.trim() : fallback;
	return url.replace(/\/+$/, '');
}

export async function getApiUrls(
	context: RequestContext,
): Promise<{ baseUrl: string; mediaUrl: string }> {
	const credentials = await context.getCredentials(CREDENTIAL_NAME);
	return {
		baseUrl: trimUrl(credentials.baseUrl, DEFAULT_BASE_URL),
		mediaUrl: trimUrl(credentials.mediaUrl, DEFAULT_MEDIA_URL),
	};
}

/**
 * One authenticated request to the Tokenomat gateway (`gateway`) or to the media API (`media`).
 * The API key is attached by the credential, never by the node.
 */
export async function tokenomatApiRequest(
	context: RequestContext,
	api: TokenomatApi,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
	qs?: IDataObject,
): Promise<IDataObject> {
	const urls = await getApiUrls(context);
	const options: IHttpRequestOptions = {
		method,
		url: `${api === 'gateway' ? urls.baseUrl : urls.mediaUrl}${path}`,
		headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
		json: true,
	};
	if (body !== undefined) options.body = body;
	if (qs !== undefined && Object.keys(qs).length > 0) options.qs = qs;

	return (await context.helpers.httpRequestWithAuthentication.call(
		context,
		CREDENTIAL_NAME,
		options,
	)) as IDataObject;
}
