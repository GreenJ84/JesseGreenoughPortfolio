'use client';

import Link from 'next/link';


import css from './Data.module.css';

const cards = [
	{ label: 'PDF library', description: 'Upload, review, rename, and remove unlinked PDF documents.', href: '/admin/data/documents', type: 'documents', icon: '🗂️' },
	{ label: 'Resumes', description: 'Manage resume PDFs, previews, and versions.', href: '/admin/data/resumes', type: 'resume', icon: '📄' },
	{
		label: 'Skills',
		description: 'Manage skill ratings, icons, visibility, and display order.',
		href: '/admin/data/skills',
		type: 'skills',
		icon: '🧰',
	},
	{
		label: 'Projects',
		description:
			'Manage your portfolio projects, add new work, edit details, and showcase your best builds.',
		href: '/admin/data/projects',
		type: 'project',
		icon: '🛠️',
	},
	{
		label: 'Certifications',
		description:
			'Track your certifications, add new achievements, and keep your credentials up to date.',
		href: '/admin/data/certifications',
		type: 'certification',
		icon: '🎓',
	},
	{
		label: 'Education',
		description: 'Edit your education history, degrees, and academic highlights.',
		href: '/admin/data/education',
		type: 'education',
		icon: '🏫',
	},
	{
		label: 'Work',
		description: 'Update your work experience, roles, and professional journey.',
		href: '/admin/data/work',
		type: 'work',
		icon: '💼',
	},
];

export default function DataPage() {
	return (
		<main className={css.dataNavMain}>
			<h1 className={css.dataNavTitle}>Manage Portfolio Data</h1>
			<div className={css.dataNavGrid}>
				{cards.map((card) => (
					<Link
						key={card.type}
						href={card.href}
						className={css.dataNavCard}
					>
						<div className={css.cardIcon}>{card.icon}</div>
						<div>
							<h2 className={css.cardTitle}>{card.label}</h2>
							<p className={css.cardDesc}>{card.description}</p>
						</div>
					</Link>
				))}
			</div>
		</main>
	);
}
