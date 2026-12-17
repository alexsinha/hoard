import type { FieldType, Style } from './types';

export interface Template {
	id: string;
	name: string;
	style: Style;
	color: string;
	icon?: string;
	settings?: Record<string, unknown>;
	fields: { label: string; type: FieldType; options?: string[]; inList?: boolean }[];
}

/** Filled in from TMDB by "Fetch posters and details". */
const MOVIE_DETAILS: Template['fields'] = [
	{ label: 'Rated', type: 'text', inList: false },
	{ label: 'Runtime', type: 'number', inList: false },
	{ label: 'Genre', type: 'tags', inList: false },
	{ label: 'Director', type: 'text', inList: false },
	{ label: 'Studio', type: 'text', inList: false },
	{ label: 'Budget', type: 'money', inList: false },
	{ label: 'Revenue', type: 'money', inList: false }
];

/** Starting points for the collections in the spec. Everything can be changed after creating. */
export const TEMPLATES: Template[] = [
	{
		id: 'theater',
		icon: 'ticket',
		name: 'Theater visits',
		style: 'log',
		color: '#8B7BFF',
		settings: { source: 'tmdb', groupBy: 'date:month', regal: { prices: [{ from: '2020-01-01', monthlyFee: 25, ticketPrice: 17 }] } },
		fields: [
			{ label: 'Movie', type: 'text' },
			{ label: 'Date', type: 'date' },
			{ label: 'Time', type: 'time' },
			{ label: 'Rating', type: 'rating' },
			{ label: 'Comments', type: 'longtext' },
			{ label: 'Theater', type: 'text' },
			...MOVIE_DETAILS
		]
	},
	{
		id: 'movies',
		icon: 'disc',
		name: 'Movie collection',
		style: 'owned',
		color: '#5E8BFF',
		settings: { source: 'tmdb' },
		fields: [
			{ label: 'Title', type: 'text' },
			{ label: 'Format', type: 'select', options: ['4K', 'Blu-ray', 'DVD', 'Digital'] },
			{ label: 'Edition', type: 'text' },
			{ label: 'Year', type: 'number' },
			...MOVIE_DETAILS
		]
	},
	{
		id: 'starwars-comics',
		icon: 'comic',
		name: 'Star Wars comics',
		style: 'checklist',
		color: '#7FB2FF',
		settings: { source: 'metron', formats: ['single'], follow: ['Star Wars'], groupBy: 'series' },
		fields: [
			{ label: 'Series', type: 'text' },
			{ label: 'Issue', type: 'number' },
			{ label: 'Variant', type: 'boolean' },
			{ label: 'Cover date', type: 'date' },
			{ label: 'Condition', type: 'select', options: ['Mint', 'Near mint', 'Very fine', 'Fine', 'Good'] },
			{ label: 'Estimated value', type: 'money' }
		]
	},
	{
		id: 'hellboy',
		icon: 'flame',
		name: 'Hellboy',
		style: 'checklist',
		color: '#C7A6FF',
		settings: { source: 'metron', formats: ['trade'], follow: ['Hellboy'] },
		fields: [
			{ label: 'Title', type: 'text' },
			{ label: 'Volume', type: 'number' },
			{ label: 'ISBN', type: 'text' },
			{ label: 'Estimated value', type: 'money' }
		]
	},
	{
		id: 'starwars-novels',
		icon: 'book',
		name: 'Star Wars novels',
		style: 'checklist',
		color: '#A5B4FC',
		settings: { source: 'hardcover', follow: ['Star Wars'] },
		fields: [
			{ label: 'Title', type: 'text' },
			{ label: 'Author', type: 'text' },
			{ label: 'Era', type: 'text' },
			{ label: 'Read', type: 'boolean' }
		]
	},
	{
		id: 'hardrock',
		icon: 'guitar',
		name: 'Hard Rock pins',
		style: 'checklist',
		color: '#E08AE8',
		settings: { groupBy: 'country' },
		fields: [
			{ label: 'City', type: 'text' },
			{ label: 'Country', type: 'text' },
			{ label: 'State or province', type: 'text' },
			{ label: 'Cafe status', type: 'select', options: ['OPEN', 'CLOSED'] },
			{ label: 'Opened', type: 'date' },
			{ label: 'Closed', type: 'date' }
		]
	},
	{
		id: 'snowflakes',
		icon: 'snowflake',
		name: 'Swarovski snowflakes',
		style: 'checklist',
		color: '#6FD3F0',
		fields: [
			{ label: 'Year', type: 'number' },
			{ label: 'Name', type: 'text' }
		]
	}
];
