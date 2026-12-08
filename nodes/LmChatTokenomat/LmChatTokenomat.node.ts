import { supplyModel } from '@n8n/ai-node-sdk';
import type { INodeType, INodeTypeDescription, ISupplyDataFunctions } from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { modelProperty, prefersResponsesApi, searchModels } from '../Tokenomat/shared/models';
import {
	CREDENTIAL_NAME,
	DEFAULT_BASE_URL,
	trimUrl,
	USER_AGENT,
} from '../Tokenomat/shared/transport';

type ModelOptions = {
	api?: 'auto' | 'chatCompletions' | 'responses';
	maxRetries?: number;
	maxTokens?: number;
	temperature?: number;
	timeout?: number;
	topP?: number;
};

export class LmChatTokenomat implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Tokenomat Chat Model',
		name: 'lmChatTokenomat',
		icon: { light: 'file:../../icons/tokenomat.svg', dark: 'file:../../icons/tokenomat.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{$parameter["model"]?.value || $parameter["model"]}}',
		description:
			'Use Claude, GPT and Gemini models with the AI Agent and AI chains through one Tokenomat API key',
		defaults: {
			name: 'Tokenomat Chat Model',
		},
		codex: {
			categories: ['AI'],
			subcategories: {
				AI: ['Language Models', 'Root Nodes'],
				'Language Models': ['Chat Models (Recommended)'],
			},
			resources: {
				primaryDocumentation: [
					{
						url: 'https://tokenomat.ai/docs/n8n?utm_source=n8n&utm_medium=node',
					},
				],
			},
		},
		inputs: [],
		outputs: [NodeConnectionTypes.AiLanguageModel],
		outputNames: ['Model'],
		credentials: [
			{
				name: CREDENTIAL_NAME,
				required: true,
			},
		],
		properties: [
			modelProperty,
			{
				displayName: 'Options',
				name: 'options',
				placeholder: 'Add Option',
				description: 'Additional options to add',
				type: 'collection',
				default: {},
				options: [
					{
						displayName: 'API',
						name: 'api',
						type: 'options',
						default: 'auto',
						description: 'Which API of the Tokenomat gateway the model is called through',
						options: [
							{
								name: 'Automatic',
								value: 'auto',
								description: 'Responses API for GPT models, Chat Completions for Claude and Gemini models',
							},
							{
								name: 'Chat Completions',
								value: 'chatCompletions',
							},
							{
								name: 'Responses',
								value: 'responses',
								description: 'Available for GPT models',
							},
						],
					},
					{
						displayName: 'Max Retries',
						name: 'maxRetries',
						type: 'number',
						typeOptions: { minValue: 0 },
						default: 2,
						description: 'Maximum number of retries to attempt when a request does not go through',
					},
					{
						displayName: 'Maximum Number of Tokens',
						name: 'maxTokens',
						type: 'number',
						typeOptions: { minValue: 1 },
						default: 4096,
						description:
							'The maximum number of tokens the model may generate in one answer. Output tokens are billed.',
					},
					{
						displayName: 'Sampling Temperature',
						name: 'temperature',
						type: 'number',
						typeOptions: { minValue: 0, maxValue: 2, numberPrecision: 1 },
						default: 0.7,
						description:
							'Controls randomness. Lower values make the answer more focused and repeatable. Some models accept only their default value.',
					},
					{
						displayName: 'Timeout',
						name: 'timeout',
						type: 'number',
						typeOptions: { minValue: 1000 },
						default: 360000,
						description: 'Maximum amount of time a request is allowed to take in milliseconds',
					},
					{
						displayName: 'Top P',
						name: 'topP',
						type: 'number',
						typeOptions: { minValue: 0, maxValue: 1, numberPrecision: 2 },
						default: 1,
						description:
							'Nucleus sampling: the model considers the tokens within this probability mass. Change this or the temperature, not both.',
					},
				],
			},
		],
	};

	methods = {
		listSearch: {
			searchModels,
		},
	};

	async supplyData(this: ISupplyDataFunctions, itemIndex: number) {
		const credentials = await this.getCredentials(CREDENTIAL_NAME);
		const model = this.getNodeParameter('model', itemIndex, '', { extractValue: true }) as string;
		if (typeof model !== 'string' || model.trim() === '') {
			throw new NodeOperationError(this.getNode(), "Choose a model in 'Model'", { itemIndex });
		}
		const options = this.getNodeParameter('options', itemIndex, {}) as ModelOptions;
		const api = options.api ?? 'auto';

		return supplyModel(this, {
			type: 'openai',
			baseUrl: trimUrl(credentials.baseUrl, DEFAULT_BASE_URL),
			apiKey: credentials.apiKey as string,
			model: model.trim(),
			defaultHeaders: { 'User-Agent': USER_AGENT },
			useResponsesApi: api === 'auto' ? prefersResponsesApi(model.trim()) : api === 'responses',
			temperature: options.temperature,
			maxTokens: options.maxTokens,
			topP: options.topP,
			timeout: options.timeout,
			maxRetries: options.maxRetries,
		});
	}
}
