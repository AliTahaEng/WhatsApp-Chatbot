/** Linux tells names apart by their case, a Mac does not: every required file must exist by its exact name. */
const fs = require('fs');
const path = require('path');

function sources(folder) {
    return fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
        const full = path.join(folder, entry.name);
        return entry.isDirectory() ? sources(full) : entry.name.endsWith('.js') ? [full] : [];
    });
}

test('required files exist by their exact names', () => {
    const root = path.join(__dirname, '..');
    const missing = [];
    for (const file of [path.join(root, 'app.js'), ...sources(path.join(root, 'nodejs/src')), ...sources(path.join(root, 'scripts'))]) {
        for (const [, name] of fs.readFileSync(file, 'utf8').matchAll(/require\('(\.[^']+)'\)/g)) {
            const target = path.resolve(path.dirname(file), name.endsWith('.js') ? name : `${name}.js`);
            const names = fs.existsSync(path.dirname(target)) ? fs.readdirSync(path.dirname(target)) : [];
            if (!names.includes(path.basename(target))) missing.push(`${path.relative(root, file)}: ${name}`);
        }
    }
    expect(missing).toEqual([]);
});

describe('calculator', () => {
    const CalculatorPlugin = require('../nodejs/src/plugins/core/CalculatorPlugin');
    const calculate = async (expression) => {
        const plugin = new CalculatorPlugin();
        await plugin.initialize({});
        return (await plugin.tools.calculate.execute({ expression })).result;
    };

    test.each([['17 * 23', 391], ['sqrt(16) + 2^3', 12], ['-(2 + 3) * 1.5', -7.5], ['pi * 0 + 1e3', 1000]])('%s', async (expression, result) => {
        expect(await calculate(expression)).toBe(result);
    });

    // The expression comes from a chat message, and the answer from running it inside the bot
    test.each(['globalThis.process.pid', 'process.exit()', 'constructor.constructor(1)', 'Math.constructor.length', '(1).toFixed.length'])('%s is refused', async (expression) => {
        await expect(calculate(expression)).rejects.toThrow('Only numbers');
    });
});

describe('file manager', () => {
    const os = require('os');
    const FileManagerPlugin = require('../nodejs/src/plugins/core/FileManagerPlugin');

    test('keeps to its folder', async () => {
        const base = fs.mkdtempSync(path.join(os.tmpdir(), 'files-'));
        fs.writeFileSync(`${base}-other.txt`, 'private');
        const plugin = new FileManagerPlugin();
        await plugin.initialize({ baseDirectory: path.relative(process.cwd(), base) });

        expect(plugin.validatePath('note.txt')).toBe(path.join(base, 'note.txt'));
        for (const outside of ['a/../../secret.txt', `../${path.basename(base)}-other.txt`, '/etc/hosts.txt']) {
            let result;
            try { result = plugin.validatePath(outside); } catch { result = 'refused'; }
            expect(result === 'refused' || result.startsWith(base + path.sep)).toBe(true);
        }
    });
});
