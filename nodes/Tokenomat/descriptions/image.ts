import type { INodeProperties } from 'n8n-workflow';

const showForGenerate = { resource: ['image'], operation: ['generate'] };

const ASPECT_RATIOS = [
	'1:1',
	'3:2',
	'2:3',
	'4:3',
	'3:4',
	'4:5',
	'5:4',
	'9:16',
	'16:9',
	'21:9',
	'1:4',
	'4:1',
	'1:8',
	'8:1',
	'9:21',
];

export const imageFields: INodeProperties[] = [
	{
		displayName: 'Model',
		name: 'imageModel',
		type: 'options',
		default: 'nano-banana-2-lite',
		description:
			'The image model. Prices per image are on the <a href="https://tokenomat.ai/models?utm_source=n8n&utm_medium=node" target="_blank">models page</a>. To use a model that is not listed, switch to an expression and enter its ID.',
		displayOptions: { show: showForGenerate },
		options: [
			{ name: 'GPT Image 2.6 Flare', value: 'gpt-image-2.6-flare' },
			{ name: 'GPT Image 2.6 Sunburst', value: 'gpt-image-2.6-sunburst' },
			{ name: 'Nano Banana 2', value: 'nano-banana-2' },
			{ name: 'Nano Banana 2 Lite', value: 'nano-banana-2-lite' },
			{ name: 'Nano Banana 2.1', value: 'nano-banana-2-1' },
			{ name: 'Nano Banana Pro', value: 'nano-banana-pro' },
			{ name: 'Qwen Image 3.0 Pro', value: 'qwen-image-3.0-pro' },
		],
	},
	{
		displayName: 'Prompt',
		name: 'prompt',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		default: '',
		placeholder: 'e.g. Studio photo of a ceramic mug on linen, soft daylight',
		description: 'What to generate. English works best.',
		displayOptions: { show: showForGenerate },
	},
	{
		displayName: 'Aspect Ratio',
		name: 'aspectRatio',
		type: 'options',
		default: '1:1',
		description:
			'The shape of the image. The panoramic ratios 1:4, 4:1, 1:8 and 8:1 work only with Nano Banana models, and 9:21 only with Nano Banana 2.1.',
		displayOptions: { show: showForGenerate },
		options: ASPECT_RATIOS.map((ratio) => ({ name: ratio, value: ratio })),
	},
	{
		displayName: 'Resolution',
		name: 'resolution',
		type: 'options',
		default: '1024',
		description:
			'The size of the longer side in pixels. The allowed values and the price depend on the model.',
		displayOptions: { show: showForGenerate },
		options: [
			{ name: '512', value: '512' },
			{ name: '1024', value: '1024' },
			{ name: '2048', value: '2048' },
			{ name: '4096', value: '4096' },
		],
	},
	{
		displayName: 'Wait for Completion',
		name: 'waitForCompletion',
		type: 'boolean',
		default: true,
		description:
			'Whether to wait until the image is ready. Turn off to get the job ID at once and read the result later with Generation > Get.',
		displayOptions: { show: showForGenerate },
	},
	{
		displayName: 'Download Image',
		name: 'download',
		type: 'boolean',
		default: true,
		description:
			'Whether to download the image into a binary field. When turned off, the output contains only links, which are valid for 24 hours.',
		displayOptions: { show: { ...showForGenerate, waitForCompletion: [true] } },
	},
	{
		displayName: 'Put Output in Field',
		name: 'binaryPropertyName',
		type: 'string',
		default: 'data',
		placeholder: 'e.g. data',
		hint: 'The name of the output binary field to put the image in',
		displayOptions: { show: { ...showForGenerate, waitForCompletion: [true], download: [true] } },
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: showForGenerate },
		options: [
			{
				displayName: 'Idempotency Key',
				name: 'idempotencyKey',
				type: 'string',
				default: '',
				placeholder: 'e.g. order-1042-cover',
				description:
					'A unique string of up to 64 characters. A retry with the same key never charges twice and returns the original job. Leave empty to let the node use a key of its own for this execution and item, so Retry On Fail never charges twice.',
			},
			{
				displayName: 'Maximum Wait Time (Seconds)',
				name: 'maxWaitSeconds',
				type: 'number',
				typeOptions: { minValue: 5, maxValue: 600 },
				default: 180,
				description:
					'How long to wait for the image when \'Wait for Completion\' is on. Images usually finish in 10 to 60 seconds.',
			},
			{
				displayName: 'Negative Prompt',
				name: 'negativePrompt',
				type: 'string',
				default: '',
				placeholder: 'e.g. text, watermark',
				description: 'What to avoid in the image, up to 1000 characters',
			},
			{
				displayName: 'Output Format',
				name: 'outputFormat',
				type: 'options',
				default: 'jpeg',
				options: [
					{ name: 'JPEG', value: 'jpeg' },
					{ name: 'PNG', value: 'png' },
					{ name: 'WebP', value: 'webp' },
				],
			},
			{
				displayName: 'Reference Images',
				name: 'referenceImages',
				type: 'string',
				typeOptions: { multipleValues: true, multipleValueButtonText: 'Add Reference Image' },
				default: [],
				placeholder: 'e.g. https://example.com/product.png',
				description:
					'Images of the subject, product or style to follow: a public image URL or the job ID of a completed image generation of this account. Limits per model apply.',
			},
			{
				displayName: 'Seed',
				name: 'seed',
				type: 'number',
				typeOptions: { minValue: 0, maxValue: 2147483647 },
				default: 0,
				description:
					'A number for reproducible results. Not accepted by Nano Banana 2.1 and ignored by GPT Image models.',
			},
		],
	},
];
