import API from "../../api/api";


const store = { index: null, byCode: null, promise: null };
const norm = (s) => String(s ?? "").replace(/[.\s]/g, "");

// Loads the full HS list once per session. Safe to call many times.
export function loadHsCodes() {
    if (store.index) return Promise.resolve(store.index);
    if (!store.promise) {
        store.promise = API.get("/searchHsCode/", { params: { all: 1 } })
            .then((res) => {
                const rows = res.data || [];
                store.index = rows.map((r) => ({
                    row: r,
                    digits: norm(r.HSCode),
                    desc: String(r.Description ?? "").toLowerCase(),
                }));
                store.byCode = new Map(store.index.map((it) => [it.digits, it.row]));
                return store.index;
            })
            .catch((err) => {
                store.promise = null; // 
                throw err;
            });
    }
    return store.promise;
}

// Start downloading as soon as any module imports this file.
loadHsCodes().catch(() => { });

// Instant search on BOTH code and description.
// Order: exact code -> code starts-with -> description contains (all words).
// Returns null only while the list is still downloading.
export function searchHsLocal(q, limit = 50) {
    if (!store.index) return null;
    const text = String(q ?? "").trim();
    if (!text) return [];

    const isNumeric = /^[\d.\s]+$/.test(text);
    const digits = isNumeric ? norm(text) : "";
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);

    const codeMatches = [];
    const descMatches = [];

    for (const it of store.index) {
        if (digits && it.digits.startsWith(digits)) {
            codeMatches.push(it.row);
        } else if (words.every((w) => it.desc.includes(w))) {
            descMatches.push(it.row);
        }
        if (codeMatches.length + descMatches.length >= limit) break;
    }

    const result = [...codeMatches, ...descMatches].slice(0, limit);

    // exact code match goes to the top
    if (digits) {
        const exact = store.byCode.get(digits);
        if (exact) return [exact, ...result.filter((r) => r !== exact)];
    }
    return result;
}

export function getHsRow(code) {
    return store.byCode ? store.byCode.get(norm(code)) || null : null;
}

// Exact lookup from memory; falls back to the server only if the list failed to load.
export async function resolveHsRow(code) {
    const c = String(code ?? "").trim();
    if (!c) return null;
    try {
        await loadHsCodes();
        return getHsRow(c);
    } catch {
        try {
            const res = await API.get("/searchHsCode/", { params: { exact: c } });
            return (res.data || [])[0] || null;
        } catch {
            return null;
        }
    }
}