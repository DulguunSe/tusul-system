/* Google Form-ын хариултыг (.xlsx эсвэл .csv) гадны сангүйгээр уншина. */
(function (App) {
  'use strict';
  const U = App.util;

  /* ---------- ZIP ---------- */
  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Энэ хөтөч .xlsx уншиж чадахгүй байна. Chrome, Edge, Firefox-ын шинэ хувилбар ашиглах эсвэл CSV-ээр татаж оруулна уу.');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  function unzipIndex(buf) {
    const dv = new DataView(buf);
    const u8 = new Uint8Array(buf);
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error('Файл .xlsx бүтэцтэй биш байна.');
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const dec = new TextDecoder('utf-8');
    const files = {};
    for (let k = 0; k < count; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true);
      const csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true);
      const elen = dv.getUint16(p + 30, true);
      const clen = dv.getUint16(p + 32, true);
      const lho = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
      files[name] = { method, data: u8.subarray(start, start + csize) };
      p += 46 + nlen + elen + clen;
    }
    return files;
  }

  async function readEntry(files, name) {
    const f = files[name];
    if (!f) return null;
    let raw;
    if (f.method === 0) raw = f.data;
    else if (f.method === 8) raw = await inflateRaw(f.data);
    else throw new Error('Дэмжигдээгүй шахалттай файл байна.');
    return new TextDecoder('utf-8').decode(raw);
  }

  /* ---------- XML ---------- */
  const parseXml = (s) => new DOMParser().parseFromString(s, 'application/xml');
  const byTag = (node, tag) => Array.from(node.getElementsByTagNameNS('*', tag));
  const insideTag = (node, tag) => {
    for (let n = node.parentNode; n; n = n.parentNode) if (n.localName === tag) return true;
    return false;
  };
  const colIndex = (ref) => {
    const m = /^([A-Z]+)/.exec(ref || '');
    if (!m) return -1;
    let n = 0;
    for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  };

  async function parseXlsx(buf) {
    const files = unzipIndex(buf);
    const sst = [];
    const ss = await readEntry(files, 'xl/sharedStrings.xml');
    if (ss) {
      byTag(parseXml(ss), 'si').forEach((si) => {
        sst.push(
          byTag(si, 't')
            .filter((t) => !insideTag(t, 'rPh'))
            .map((t) => t.textContent)
            .join('')
        );
      });
    }

    let sheetPath = 'xl/worksheets/sheet1.xml';
    const wb = await readEntry(files, 'xl/workbook.xml');
    const rels = await readEntry(files, 'xl/_rels/workbook.xml.rels');
    if (wb && rels) {
      const first = byTag(parseXml(wb), 'sheet')[0];
      const rid =
        first &&
        (first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ||
          first.getAttribute('r:id'));
      const rel = byTag(parseXml(rels), 'Relationship').find((r) => r.getAttribute('Id') === rid);
      if (rel) {
        const tgt = rel.getAttribute('Target') || '';
        sheetPath = tgt.startsWith('/') ? tgt.slice(1) : `xl/${tgt.replace(/^\.\//, '')}`;
      }
    }
    const sheet = (await readEntry(files, sheetPath)) || (await readEntry(files, 'xl/worksheets/sheet1.xml'));
    if (!sheet) throw new Error('Excel файлын хуудас олдсонгүй.');

    const rows = [];
    byTag(parseXml(sheet), 'row').forEach((row) => {
      const r = [];
      let auto = 0;
      byTag(row, 'c').forEach((c) => {
        let ci = colIndex(c.getAttribute('r'));
        if (ci < 0) ci = auto;
        auto = ci + 1;
        const type = c.getAttribute('t');
        const v = byTag(c, 'v')[0];
        let val = '';
        if (type === 's') val = v ? sst[Number(v.textContent)] ?? '' : '';
        else if (type === 'inlineStr') val = byTag(c, 't').map((x) => x.textContent).join('');
        else val = v ? v.textContent : '';
        r[ci] = val;
      });
      const ri = Number(row.getAttribute('r')) - 1;
      rows[ri >= 0 ? ri : rows.length] = r;
    });
    return Array.from(rows, (r) => (r ? Array.from(r, (x) => (x == null ? '' : String(x))) : []));
  }

  /* ---------- CSV ---------- */
  function parseCsv(text) {
    text = text.replace(/^﻿/, '');
    const firstLine = text.split(/\r?\n/, 1)[0] || '';
    const counts = { ',': 0, ';': 0, '\t': 0 };
    for (const ch of firstLine) if (ch in counts) counts[ch]++;
    const delim = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    const rows = [];
    let row = [];
    let field = '';
    let q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else q = false;
        } else field += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) {
        row.push(field);
        field = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else field += ch;
    }
    if (field !== '' || row.length) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  /* ---------- Маягтын баганыг таних ---------- */
  const FIELD_RULES = [
    ['submittedAt', /^(timestamp|огноо|цагийн тэмдэг)/i],
    ['name', /төслийн нэр/i],
    ['solutionType', /шийдлийн төрөл/i],
    ['direction', /чиглэл/i],
    ['problem', /асуудал/i],
    ['solution', /шийдэл|юу хийх/i],
    ['audience', /хэнд зориулсан|хэн хэрэглэх/i],
    ['novelty', /шинэлэг/i],
    ['how', /хэрхэн хийх|технологи/i],
    ['goal', /жилийн эцэст|үр дүн/i],
    ['ideaBy', /хэн гаргасан/i],
    ['teacherName', /багшийн нэр/i],
    ['subject', /судлагдахуун/i],
    ['students', /сурагчийн нэр/i],
    ['cls', /анги/i],
    ['fileLink', /add file|зураг|эскиз|эскез|файл/i],
  ];

  function mapColumns(headers) {
    const map = {};
    headers.forEach((h, i) => {
      const text = String(h || '');
      for (const [field, re] of FIELD_RULES) {
        if (map[field] === undefined && re.test(text)) {
          map[field] = i;
          break;
        }
      }
    });
    return map;
  }

  function excelDate(v) {
    const s = String(v || '').trim();
    if (/^\d+(\.\d+)?$/.test(s)) {
      const d = new Date(Math.round((Number(s) - 25569) * 86400000));
      if (!isNaN(d)) {
        return `${d.getUTCFullYear()}-${U.pad(d.getUTCMonth() + 1)}-${U.pad(d.getUTCDate())} ${U.pad(d.getUTCHours())}:${U.pad(d.getUTCMinutes())}`;
      }
    }
    // Google CSV: 9/17/2026 15:34:07
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(s);
    if (m) return `${m[3]}-${U.pad(m[1])}-${U.pad(m[2])}${m[4] ? ` ${U.pad(m[4])}:${m[5]}` : ''}`;
    return s;
  }

  const SOFTWARE_RE = /апп|app|веб|вэб|web|сайт|site|програм|программ|систем|платформ|platform|аппликейшн|аппликэйшн|software|\bai\b|хиймэл оюун|бот|\bvr\b|\bmr\b/i;

  /** Мөрийг төслийн бичлэг болгоно */
  function toItems(rows) {
    const headerIdx = rows.findIndex((r) => r.filter((c) => String(c).trim()).length >= 3);
    if (headerIdx < 0) throw new Error('Хүснэгтэд гарчгийн мөр олдсонгүй.');
    const headers = rows[headerIdx];
    const map = mapColumns(headers);
    if (map.name === undefined) map.name = headers.length > 1 ? 1 : 0;
    const get = (r, f) => (map[f] === undefined ? '' : String(r[map[f]] ?? '').trim());
    const items = [];
    rows.slice(headerIdx + 1).forEach((r, i) => {
      if (!r.some((c) => String(c).trim())) return;
      const it = { row: headerIdx + i + 2 };
      FIELD_RULES.forEach(([f]) => {
        it[f] = get(r, f);
      });
      it.submittedAt = excelDate(it.submittedAt);
      it.software = SOFTWARE_RE.test(`${it.solutionType} ${it.how} ${it.name}`);
      items.push(it);
    });
    return { headers, map, items };
  }

  async function readFile(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith('.csv') || name.endsWith('.tsv') || file.type === 'text/csv') {
      return toItems(parseCsv(await file.text()));
    }
    return toItems(await parseXlsx(await file.arrayBuffer()));
  }

  /** "Бат, Болд; Саран" → ['Бат','Болд','Саран'] */
  function splitNames(raw) {
    return String(raw || '')
      // "12-2 Б.Бат 12-1 Д.Дорж", "10-1 ангийн сурагч Саран" гэх мэт ангийн тэмдэглэгээг тусгаарлагч болгоно
      .replace(/\d{1,2}\s*[-–]\s*\d{1,2}\s*(-?р)?\s*(ангийн|анги)?\s*(сурагчид|сурагч)?/g, ',')
      .split(/[,;\n/]+|\s+ба\s+|&/)
      .map((s) => s.trim())
      .filter((s) => s && s.length > 1);
  }

  App.xlsx = { readFile, parseCsv, parseXlsx, toItems, splitNames, excelDate };
})(window.App);
