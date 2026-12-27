const byId = id => document.getElementById(id);
let market = null;
const price = item => market?.prices[item.id];
function money(value, unit = 'div') {
    const amount = unit === 'ex' ? value * market.exalted : value;
    return (amount > 0 && amount < .01 ? '<0.01' : amount.toLocaleString('en-US', { maximumFractionDigits: 2 })) + ' ' + unit;
}
function priceText(item, both = false) {
    const v = price(item);
    if (!v) return market ? 'Unpriced' : '—';
    return both ? money(v) + ' · ' + money(v, 'ex') : money(v, v < 1 ? 'ex' : 'div');
}
function marketFilter(list) {
    const f = byId('priceFilter').value;
    const order = byId('sortPrice').value;
    const result = list.filter(i => f === 'all' || (f === 'none' ? !price(i) : price(i) >= Number(f)));
    if (order !== 'default') {
        result.sort((a,b) => {
            const x = price(a), y = price(b);
            if (!x || !y) return Number(!!y) - Number(!!x);
            return order === 'high' ? y - x : x - y;
        });
    }
    return result;
}
function marketSummary() {
    if (!market) return;
    let owned = 0, missing = 0, count = 0, rare = 0;
    for (const i of items) {
        const value = price(i);
        if (!value) continue;
        count++;
        if (value >= 5) rare++;
        if (collected.has(i.id.trim())) owned += value;
        else missing += value;
    }
    byId('ownedValue').textContent = money(owned);
    byId('missingValue').textContent = money(missing);
    byId('highCount').textContent = rare;
    byId('league').textContent = market.league;
    const age = Date.now() - Date.parse(market.updated);
    byId('marketInfo').textContent = count + '/' + items.length + ' priced · ' +
        (age > 12*3600000 ? 'Stale · ' : '') + new Date(market.updated).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
}
function acceptSnapshot(data) {
    if (!data || !Number.isFinite(Date.parse(data.updated)) || !data.league || !(data.exalted > 0) ||
        !data.prices || Object.values(data.prices).some(v=> !Number.isFinite(v) || v <= 0) ||
        items.filter(i=>data.prices[i.id]).length < items.length * .8 ||
        (market && Date.parse(market.updated) >= Date.parse(data.updated))) return;
    market = data;
    byId('priceFilter').disabled = byId('sortPrice').disabled = false;
    marketSummary();
    renderItems();
    if (currentDialogItem) byId('dialogPrice').textContent = priceText(currentDialogItem,true);
    try { localStorage.setItem('poe2-market-v1',JSON.stringify(data)); } catch {}
}
async function loadMarket() {
    const remote = 'https://raw.githubusercontent.com/yuufs213/POE2-UNIQUES/main/prices.json';
    await Promise.all([remote, './prices.json'].map(async url => {
        try {
            const res = await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout?.(15000)});
            if (res.ok) acceptSnapshot(await res.json());
        } catch {}
    }));
    if (!market) byId('marketInfo').textContent = 'Prices unavailable. Try again when online.';
    marketSummary();
}
function startMarket() {
    for (const id of ['priceFilter','sortPrice']) byId(id).onchange = renderItems;
    try { acceptSnapshot(JSON.parse(localStorage.getItem('poe2-market-v1'))); } catch {}
    loadMarket();
    setInterval(loadMarket, 60 * 60 * 1000);
}
