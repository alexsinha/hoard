/** Icons a collection can show next to its name. 24×24 stroke paths; "dot" is a plain colour dot. */
export const COLLECTION_ICONS: Record<string, { label: string; d: string }> = {
	dot: { label: 'Dot', d: '' },
	ticket: { label: 'Ticket', d: 'M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4zM14 6v2M14 11v2M14 16v2' },
	film: { label: 'Film', d: 'M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4' },
	disc: { label: 'Disc', d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z' },
	popcorn: { label: 'Popcorn', d: 'M6 9h12l-1.5 12h-9zM10 9l.5 12M14 9l-.5 12M7 9a2.5 2.5 0 0 1 2-4 3 3 0 0 1 6 0 2.5 2.5 0 0 1 2 4' },
	comic: { label: 'Comic', d: 'M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5' },
	book: { label: 'Book', d: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3M9 7h6' },
	flame: { label: 'Flame', d: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4.5 2.5-7 1.5 1 2.5 2.5 2.5 4 1-2 1-5 1-8z' },
	saber: { label: 'Saber', d: 'M5 19l2-2M4 17l3 3M7.5 16.5L19 5' },
	star: { label: 'Star', d: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z' },
	guitar: { label: 'Guitar', d: 'M15 4l5 5M18 2.5l3.5 3.5M17.5 6.5L12 12M11.5 11a3.5 3.5 0 0 0-4.6.6 2.5 2.5 0 0 0-2.6 2.2c-.3 2.3 1.8 5 4.4 4.6a2.5 2.5 0 0 0 2.2-2.6 3.5 3.5 0 0 0 .6-4.6zM8.5 15.5h.01' },
	pin: { label: 'Map pin', d: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4z' },
	snowflake: { label: 'Snowflake', d: 'M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2' },
	gem: { label: 'Gem', d: 'M6 3h12l3 6-9 12L3 9zM3 9h18M9 3l3 6 3-6' },
	cards: { label: 'Cards', d: 'M8 3h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM4 7v12a2 2 0 0 0 2 2h10' },
	coin: { label: 'Coin', d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM14.5 9.5c0-1-1-1.5-2.5-1.5s-2.5.6-2.5 1.7c0 2.3 5 1.3 5 3.8 0 1-1 1.5-2.5 1.5s-2.5-.5-2.5-1.5M12 6.5V8M12 16v1.5' },
	music: { label: 'Music', d: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z' },
	game: { label: 'Game', d: 'M7 8h10a5 5 0 0 1 5 5v1a3 3 0 0 1-5.4 1.8L15 14H9l-1.6 1.8A3 3 0 0 1 2 14v-1a5 5 0 0 1 5-5zM7 10.5v3M5.5 12h3M16 11h.01M18 13h.01' },
	trophy: { label: 'Trophy', d: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M10 17h4v4h-4z' },
	camera: { label: 'Camera', d: 'M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z' },
	heart: { label: 'Heart', d: 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z' },
	box: { label: 'Box', d: 'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8' }
};

export const iconFor = (name: string | null | undefined) => COLLECTION_ICONS[name ?? ''] ?? COLLECTION_ICONS.dot;
