import type { INodeProperties } from 'n8n-workflow';

import { modelProperty } from '../shared/models';

const showForMessage = { resource: ['text'], operation: ['message'] };

export const textFields: INodeProperties[] = [
	{ ...modelProperty, displayOptions: { show: showForMessage } },
	{
		displayName: 'Messages',
		name: 'messages',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true, sortable: true },
		placeholder: 'Add Message',
		default: { values: [{ role: 'user', content: '' }] },
		displayOptions: { show: showForMessage },
		options: [
			{
				displayName: 'Message',
				name: 'values',
				values: [
					{
						displayName: 'Role',
						name: 'role',
						type: 'options',
						default: 'user',
						options: [
							{
								name: 'User',
								value: 'user',
								description: 'Send a message as the user and get an answer from the model',
							},
							{
								name: 'Assistant',
								value: 'assistant',
								description: 'An earlier answer of the model, to continue a conversation',
							},
							{
								name: 'System',
								value: 'system',
								description: 'Instructions that set the behaviour and tone of the model',
							},
						],
					},
					{
						displayName: 'Text',
						name: 'content',
						type: 'string',
						typeOptions: { rows: 3 },
						default: '',
						placeholder: 'e.g. Summarize this text in two sentences',
						description: 'The text of the message',
					},
				],
			},
		],
	},
	{
		displayName: 'Simplify',
		name: 'simplify',
		type: 'boolean',
		default: true,
		description: 'Whether to return a simplified version of the response instead of the raw data',
		displayOptions: { show: showForMessage },
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: showForMessage },
		options: [
			{
				displayName: 'Maximum Number of Tokens',
				name: 'maxTokens',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 1024,
				description:
					'The maximum number of tokens the model may generate in the answer. Output tokens are billed.',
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
];
