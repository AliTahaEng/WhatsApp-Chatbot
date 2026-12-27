const DocumentExtractor = require('../nodejs/src/media/utils/DocumentExtractor');

/** The smallest PDF that says something. */
function pdf(text) {
    const content = `BT /F1 24 Tf 72 700 Td (${text}) Tj ET`;
    const objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
        `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
    ];
    let file = '%PDF-1.4\n';
    const offsets = objects.map((object, i) => {
        const offset = file.length;
        file += `${i + 1} 0 obj\n${object}\nendobj\n`;
        return offset;
    });
    const start = file.length;
    file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    file += offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
    return Buffer.from(`${file}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`);
}

test('the text of a PDF is read', async () => {
    const extractor = new DocumentExtractor();
    await extractor.initialize();

    const result = await extractor.extract(pdf('Invoice 42'), 'application/pdf');

    expect(result).toMatchObject({ text: 'Invoice 42', pages: 1 });
});
