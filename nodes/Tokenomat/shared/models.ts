import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchResult,
	INodeProperties,
} from 'n8n-workflow';

import { tokenomatApiRequest } from './transport';

const VENDOR_NAMES: Record<string, string> = {
	anthropic: 'Anthropic',
	openai: 'OpenAI',
	google: 'Google',
};

/** Model picker shared by the Tokenomat node and the Tokenomat Chat Model node. */
export const modelProperty: INodeProperties = {
	displayName: 'Model',
	name: 'model',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	description:
		'The model that generates the answer. The list is loaded from your Tokenomat account. <a href="https://tokenomat.ai/models?utm_source=n8n&utm_medium=node" target="_blank">Models and prices</a>.',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			typeOptions: {
				searchListMethod: 'searchModels',
				searchable: true,
			},
		},
		{
			displayName: 'ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. claude-haiku-5-5',
		},
	],
};

/** Models of the gateway (`GET /models`), filtered by the text typed into the picker. */
export async function searchModels(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	const response = await tokenomatApiRequest(this, 'gateway', 'GET', '/models');
	const models = Array.isArray(response.data) ? (response.data as IDataObject[]) : [];
	const needle = (filter ?? '').trim().toLowerCase();

	const results = models
		.filter((model) => typeof model.id === 'string' && model.id !== '')
		.map((model) => {
			const id = model.id as string;
			const vendor = typeof model.owned_by === 'string' ? model.owned_by : '';
			return { name: id, value: id, description: VENDOR_NAMES[vendor] ?? vendor };
		})
		.filter(
			(model) =>
				!needle ||
				model.value.toLowerCase().includes(needle) ||
				model.description.toLowerCase().includes(needle),
		)
		.sort((a, b) => a.name.localeCompare(b.name));

	return { results };
}

/**
 * With the AI Agent, GPT models call tools reliably only over the Responses API of the gateway;
 * Claude and Gemini models use Chat Completions (tested matrix: https://tokenomat.ai/docs/n8n).
 */
export function prefersResponsesApi(model: string): boolean {
	return model.toLowerCase().startsWith('gpt-');
}
