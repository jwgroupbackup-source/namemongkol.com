import type { Article } from '@/data/articles';
import { textFromCell } from './articleNameTables';
import { nameKey } from './nameVisibility';

type TableArticle = Pick<Article, 'slug' | 'content'>;
const tables = /<table\b[\s\S]*?<\/table>/gi;
const rows = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
const cells = /<td\b([^>]*)>([\s\S]*?)<\/td>/gi;

// Identify recommendations by the column headings, never by a substring of
// the article. Pet names and celebrity calculation examples are separate data.
function nameColumn(table: string) {
    const headings = [...table.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map(cell => textFromCell(cell[1]));
    const index = headings.findIndex(label => /^(?:ชื่อและความหมาย|ตัวอย่างชื่อ(?:จากบทความ)?|ชื่อเล่นมงคล)$/.test(label)
        || (/^ชื่อ(?:จริง|\s*\((?:Thai|ไทย)\))?$/i.test(label) && headings.some(h => /^(?:ความหมาย|คำอ่าน)/.test(h))));
    if (index === -1) return null;
    return { index, label: headings[index], numbered: /^(?:#|ลำดับ)$/.test(headings[0]) };
}

type NameColumn = NonNullable<ReturnType<typeof nameColumn>>;
function rowKeys(body: string, column: NameColumn) {
    let index = 0;
    for (const cell of body.matchAll(cells)) {
        if (index++ !== column.index) continue;
        const raw = column.label === 'ชื่อและความหมาย'
            ? /<strong\b[^>]*>([\s\S]*?)<\/strong>/i.exec(cell[2])?.[1] ?? cell[2]
            : cell[2];
        const name = textFromCell(raw);
        return column.label.startsWith('ตัวอย่างชื่อ') ? name.split(',').map(nameKey) : [nameKey(name)];
    }
    return [];
}

export function* articleNameKeys(article: TableArticle) {
    if (/(?:^|-)(?:pets?|cats?|dogs?|celebrity)(?:-|$)|-name-analysis$/i.test(article.slug)) return;
    for (const match of article.content.matchAll(tables)) {
        const column = nameColumn(match[0]);
        if (!column) continue;
        for (const row of match[0].matchAll(rows)) {
            for (const key of rowKeys(row[1], column)) if (key) yield key;
        }
    }
}

export function hasArticleNameTable(article: TableArticle, changed?: ReadonlySet<string>) {
    for (const key of articleNameKeys(article)) if (!changed || changed.has(key)) return true;
    return false;
}

/** Filter the render copy before metadata, counts, links and search fields are generated. */
export function visibleArticleNameRows(article: Article, withdrawn: ReadonlySet<string>): Article {
    if (!withdrawn.size || !hasArticleNameTable(article)) return article;
    const monday = article.slug === 'monday-girl-names-2569-no-sara';
    const sunday = article.slug === 'sunday-boy-names-2569-avoid-kalakini';
    const women = article.slug === '100-auspicious-women-names-2026';
    const counts: number[] = [];
    let total = 0;
    let content = article.content.replace(tables, table => {
        const column = nameColumn(table);
        if (!column) return table;
        let count = 0;
        const filtered = table.replace(rows, (row, body: string) => {
            if (!/<td\b/i.test(body)) return row;
            if (rowKeys(body, column).some(key => withdrawn.has(key))) return '';
            count++;
            total++;
            // Monday restarts at 1 in each group. Sunday numbers run across groups.
            if (column.numbered && (monday || sunday)) {
                return row.replace(/(<td\b[^>]*>)\d+(<\/td>)/i, (_: string, open: string, close: string) =>
                    open + (monday ? count : total) + close);
            }
            return row;
        });
        counts.push(count);
        return count ? filtered : '';
    });
    if (content === article.content) return article;
    if (!monday && !sunday && !women) return { ...article, content };

    // The women's guide has a separate eight-row introduction preceding the
    // five main groups. Only the main groups contribute to its headline.
    const headlineCount = women ? total - counts[0] : total;
    const original = monday ? 400 : sunday ? 180 : 100;
    const updateCount = (text: string) => text.replace(new RegExp(`\\b${original}(?=\\s+(?:รายการ|ไอเดีย|ชื่อ))`, 'g'), String(headlineCount));
    let toc = article.toc;
    if (monday) {
        const sections = ['charm', 'wealth', 'wisdom', 'modern'];
        toc = toc?.map(item => {
            const index = sections.indexOf(item.id);
            return index < 0 ? item : { ...item, title: item.title.replace('(100 ชื่อ)', `(${counts[index]} ชื่อ)`) };
        });
        content = content.replace(/400 รายการ/g, `${total} รายการ`)
            .replace(/(หมวด ([1-4]):[^\n]*?)\(100 ชื่อ\)/g, (_, prefix: string, number: string) => `${prefix}(${counts[Number(number) - 1]} ชื่อ)`);
    }
    return {
        ...article, content, toc,
        title: updateCount(article.title),
        excerpt: updateCount(article.excerpt),
        metaTitle: article.metaTitle && updateCount(article.metaTitle),
        metaDescription: article.metaDescription && updateCount(article.metaDescription),
    };
}
