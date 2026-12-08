import type { INodeProperties } from 'n8n-workflow';

const showForGet = { resource: ['generation'], operation: ['get'] };
const showForGetAll = { resource: ['generation'], operation: ['getAll'] };

export const generationFields: INodeProperties[] = [
	{
		displayName: 'Job ID',
		name: 'jobId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. cmhx2k9qd0001l5o8a1b2c3d4',
		description:
			'The ID of the generation, as returned by Image > Generate, Speech > Generate or Generation > Get Many',
		displayOptions: { show: showForGet },
	},
	{
		displayName: 'Download File',
		name: 'download',
		type: 'boolean',
		default: false,
		description:
			'Whether to download the first file of a completed generation into a binary field. Files are kept for 30 days.',
		displayOptions: { show: showForGet },
	},
	{
		displayName: 'Put Output in Field',
		name: 'binaryPropertyName',
		type: 'string',
		default: 'data',
		placeholder: 'e.g. data',
		hint: 'The name of the output binary field to put the file in',
		displayOptions: { show: { ...showForGet, download: [true] } },
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: showForGetAll },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { ...showForGetAll, returnAll: [false] } },
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: showForGetAll },
		options: [
			{
				displayName: 'Created Before',
				name: 'before',
				type: 'dateTime',
				default: '',
				description: 'Return only generations created before this date and time',
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'completed',
				options: [
					{ name: 'Completed', value: 'completed' },
					{ name: 'Failed', value: 'failed' },
					{ name: 'Processing', value: 'processing' },
				],
			},
			{
				displayName: 'Type',
				name: 'type',
				type: 'options',
				default: 'image',
				options: [
					{ name: 'Image', value: 'image' },
					{ name: 'Speech', value: 'speech' },
					{ name: 'Video', value: 'video' },
				],
			},
		],
	},
];
