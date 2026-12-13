import type {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import {
	generateImage,
	generateSpeech,
	getGeneration,
	getGenerations,
	getModels,
	messageModel,
	transcribeAudio,
} from './actions';
import { audioFields } from './descriptions/audio';
import { generationFields } from './descriptions/generation';
import { imageFields } from './descriptions/image';
import { modelFields } from './descriptions/model';
import { speechFields } from './descriptions/speech';
import { textFields } from './descriptions/text';
import { toNodeError } from './shared/errors';
import { searchModels } from './shared/models';
import { CREDENTIAL_NAME } from './shared/transport';

type Action = (this: IExecuteFunctions, itemIndex: number) => Promise<INodeExecutionData[]>;

const ACTIONS: Record<string, Record<string, Action>> = {
	text: { message: messageModel },
	model: { getAll: getModels },
	image: { generate: generateImage },
	speech: { generate: generateSpeech },
	audio: { transcribe: transcribeAudio },
	generation: { get: getGeneration, getAll: getGenerations },
};

export class Tokenomat implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Tokenomat',
		name: 'tokenomat',
		icon: { light: 'file:../../icons/tokenomat.svg', dark: 'file:../../icons/tokenomat.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Message Claude, GPT and Gemini models, generate images and speech and transcribe audio with one Tokenomat API key',
		defaults: {
			name: 'Tokenomat',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: CREDENTIAL_NAME,
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Audio', value: 'audio' },
					{ name: 'Generation', value: 'generation' },
					{ name: 'Image', value: 'image' },
					{ name: 'Model', value: 'model' },
					{ name: 'Speech', value: 'speech' },
					{ name: 'Text', value: 'text' },
				],
				default: 'text',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['text'] } },
				options: [
					{
						name: 'Message a Model',
						value: 'message',
						description: 'Send messages to a Claude, GPT or Gemini model and get its answer',
						action: 'Message a model',
					},
				],
				default: 'message',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['model'] } },
				options: [
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List the text models of the Tokenomat catalog, strongest first',
						action: 'Get many models',
					},
				],
				default: 'getAll',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['image'] } },
				options: [
					{
						name: 'Generate',
						value: 'generate',
						description: 'Create an image from a text prompt, optionally with reference images',
						action: 'Generate an image',
					},
				],
				default: 'generate',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['speech'] } },
				options: [
					{
						name: 'Generate',
						value: 'generate',
						description: 'Turn text into natural speech and get a WAV or MP3 file',
						action: 'Generate speech',
					},
				],
				default: 'generate',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['audio'] } },
				options: [
					{
						name: 'Transcribe',
						value: 'transcribe',
						description: 'Turn speech in an audio or video file into text',
						action: 'Transcribe audio',
					},
				],
				default: 'transcribe',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['generation'] } },
				options: [
					{
						name: 'Get',
						value: 'get',
						description: 'Get the status, the cost and the file links of an image, speech or video generation',
						action: 'Get a generation',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List the recent image, speech and video generations of your account',
						action: 'Get many generations',
					},
				],
				default: 'get',
			},
			...textFields,
			...modelFields,
			...imageFields,
			...speechFields,
			...audioFields,
			...generationFields,
		],
	};

	methods = {
		listSearch: {
			searchModels,
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const resource = this.getNodeParameter('resource', itemIndex) as string;
				const operation = this.getNodeParameter('operation', itemIndex) as string;
				const action = ACTIONS[resource]?.[operation];
				if (!action) {
					throw new NodeOperationError(
						this.getNode(),
						`The operation '${operation}' is not available for the resource '${resource}'`,
						{ itemIndex },
					);
				}
				returnData.push(...(await action.call(this, itemIndex)));
			} catch (error) {
				const nodeError = toNodeError(this.getNode(), error, itemIndex);
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: nodeError.message },
						pairedItem: { item: itemIndex },
					});
					continue;
				}
				throw nodeError;
			}
		}

		return [returnData];
	}
}
