export async function readPreviewContent(view: 'articles' | 'wallpapers' | 'phone-meanings') {
    const response = await fetch('/api/admin/preview-content?view=' + view, { cache: 'no-store' });
    if (!response.ok) throw new Error('ไม่สามารถอ่านข้อมูลบนเว็บทดลองได้');
    const { data } = await response.json();
    if (!Array.isArray(data)) throw new Error('รูปแบบข้อมูลไม่ถูกต้อง');
    return data;
}
