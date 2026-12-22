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

/**
 * Order of the model list: strongest first, by the arena.ai WebDev leaderboard (lmarena-ai/leaderboard-dataset,
 * webdev config, published 2026-11-18) — the same order as the price table on tokenomat.ai. Models that are not
 * in this list follow in alphabetical order. Update together with the catalog.
 *
 * Not in that snapshot yet: Claude Opus 5.6 and Claude Sonnet 5.6 (released 2026-12-21) take the places of the
 * versions they replace; GPT-6.3 Astra (released 2026-12-11) is placed by its preliminary score, as on the site.
 */
export const MODEL_RANK: readonly string[] = [
	'gpt-6.3-astra',
	'claude-fable-5-2',
	'claude-opus-5-6',
	'claude-opus-5-5',
	'gpt-6.2-astra',
	'claude-sonnet-5-6',
	'claude-sonnet-5-5',
	'gemini-4-carbon',
	'gemini-4-neon',
	'gpt-6-astra',
	'gpt-6.2-sol',
	'gpt-6.1-sol',
	'gemini-4-hydrogen',
	'gemini-4-argon',
	'claude-haiku-5-5',
	'gpt-6-luna',
];

/** Compares model IDs: ranked models first (strongest first), then the rest alphabetically. */
export function compareModels(a: string, b: string): number {
	const rankA = MODEL_RANK.indexOf(a);
	const rankB = MODEL_RANK.indexOf(b);
	if (rankA !== rankB) {
		if (rankA === -1) return 1;
		if (rankB === -1) return -1;
		return rankA - rankB;
	}
	return a.localeCompare(b);
}

/** Model picker shared by the Tokenomat node and the Tokenomat Chat Model node. */
export const modelProperty: INodeProperties = {
	displayName: 'Model',
	name: 'model',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	description:
		'The model that generates the answer. The list is loaded from your Tokenomat account, strongest models first. <a href="https://tokenomat.ai/models?utm_source=n8n&utm_medium=node" target="_blank">Models and prices</a>.',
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
		.sort((a, b) => compareModels(a.value, b.value));

	return { results };
}

/**
 * With the AI Agent, GPT models call tools reliably only over the Responses API of the gateway;
 * Claude and Gemini models use Chat Completions (tested matrix: https://tokenomat.ai/docs/n8n).
 */
export function prefersResponsesApi(model: string): boolean {
	return model.toLowerCase().startsWith('gpt-');
}
