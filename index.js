
// DOM AND API HELPERS
const $ = s => document.querySelector(s);

const api = async (a, body, qs = '') => {
    const r = await fetch(
        `api.php?a=${a}${qs}`,
        body
            ? { method: 'POST', body: JSON.stringify(body) }
            : {}
    );

    const d = await r.json();

    if (!r.ok) throw new Error(d.error);

    return d;
};

// APPLICATION STATE
const S = {
    tab: 'catalog',
    items: [],
    users: [],
    q: '',
    cat: '',
    st: ''
};

// UTILITY FUNCTIONS
const fmt = d =>
    new Date(d.replace(' ', 'T')).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });

function toast(m, bad) {
    const t = $('#toast');

    t.textContent = m;
    t.style.background = bad ? '#dc2626' : '#16a34a';
    t.classList.add('show');

    setTimeout(() => t.classList.remove('show'), 2800);
}

const uid = () => $('#who').value;

// LOAD APPLICATION DATA
async function load() {
    [S.items, S.users] = await Promise.all([
        api('items'),
        api('users')
    ]);

    const cur = uid();

    $('#who').innerHTML = S.users.map(u =>
        `<option value="${u.user_id}">${u.name} (${u.role})</option>`
    ).join('');

    if (cur) $('#who').value = cur;

    render();
}

// RENDER APPLICATION VIEWS
async function render() {
    const v = $('#view');

    document.querySelectorAll('nav button').forEach(b => {
        b.classList.toggle('on', b.dataset.t === S.tab);
    });

    // CATALOG TAB
    if (S.tab === 'catalog') {
        const cats = [...new Set(S.items.map(i => i.category))];

        const list = S.items.filter(i =>
            i.name.toLowerCase().includes(S.q.toLowerCase()) &&
            (!S.cat || i.category === S.cat) &&
            (!S.st || i.status === S.st)
        );

        v.innerHTML = `
            <div class="bar">
                <input
                    id="q"
                    placeholder="Search items…"
                    value="${S.q}"
                    style="flex:1;min-width:180px"
                >

                <select id="cat">
                    <option value="">All categories</option>
                    ${cats.map(c =>
                        `<option ${c === S.cat ? 'selected' : ''}>${c}</option>`
                    ).join('')}
                </select>

                <select id="st">
                    <option value="">Any status</option>
                    ${['available', 'borrowed', 'maintenance'].map(c =>
                        `<option ${c === S.st ? 'selected' : ''}>${c}</option>`
                    ).join('')}
                </select>
            </div>

            <div class="grid">
                ${list.map(i => `
                    <div class="card">
                        <span class="cat">${i.category}</span>
                        <span class="nm">${i.name}</span>
                        <span class="pill ${i.status}">${i.status}</span>

                        ${i.status === 'borrowed'
                            ? `<small style="color:var(--mut)">
                                ${i.borrower} · due ${fmt(i.due_at)}
                            </small>`
                            : ''
                        }

                        <button
                            class="btn"
                            style="margin-top:auto"
                            ${i.status !== 'available' ? 'disabled' : ''}
                            onclick="ask(${i.item_id})"
                        >
                            Borrow
                        </button>
                    </div>
                `).join('') || '<div class="empty">No items match.</div>'}
            </div>
        `;

        $('#q').oninput = e => {
            S.q = e.target.value;

            render().then(() => {
                const q = $('#q');
                q.focus();
                q.setSelectionRange(99, 99);
            });
        };

        $('#cat').onchange = e => {
            S.cat = e.target.value;
            render();
        };

        $('#st').onchange = e => {
            S.st = e.target.value;
            render();
        };
    }

    // MY LOANS TAB
    if (S.tab === 'mine') {
        const L = await api('loans', null, `&user_id=${uid()}`);
        const act = L.filter(l => !l.returned_at);

        v.innerHTML = `
            <div class="stats">
                <div class="stat">
                    <b>${act.length}/3</b>
                    Active loans
                </div>

                <div class="stat">
                    <b>${act.filter(l => +l.overdue).length}</b>
                    Overdue
                </div>

                <div class="stat">
                    <b>${L.length - act.length}</b>
                    Returned
                </div>
            </div>

            ${table(L, true)}
        `;
    }

    // ADMIN TAB
    if (S.tab === 'admin') {
        const L = await api('loans');

        v.innerHTML = `
            <h3 style="margin-top:0">Add item</h3>

            <div class="bar">
                <input id="an" placeholder="Item name">

                <select id="ac">
                    ${[
                        'Laptop',
                        'Camera',
                        'Projector',
                        'Book',
                        'Lab Equipment',
                        'Other'
                    ].map(c => `<option>${c}</option>`).join('')}
                </select>

                <button class="btn" onclick="addItem()">Add</button>
            </div>

            <h3>Maintenance</h3>

            <div class="bar">
                ${S.items.filter(i => i.status !== 'borrowed').map(i => `
                    <button
                        class="btn sec"
                        onclick="maint(${i.item_id},'${i.status === 'available' ? 'maintenance' : 'available'}')"
                    >
                        ${i.name}: ${i.status === 'available'
                            ? '→ maintenance'
                            : '→ available'
                        }
                    </button>
                `).join('')}
            </div>

            <h3>All loans</h3>

            ${table(L, false)}
        `;
    }
}

// LOANS TABLE
function table(L, ret) {
    if (!L.length) {
        return '<div class="empty">No loans yet.</div>';
    }

    return `
        <table>
            <tr>
                <th>Item</th>
                <th>Borrower</th>
                <th>Borrowed</th>
                <th>Due</th>
                <th>Status</th>
                ${ret ? '<th></th>' : ''}
            </tr>

            ${L.map(l => {
                const s = l.returned_at
                    ? 'returned'
                    : +l.overdue
                        ? 'overdue'
                        : 'borrowed';

                return `
                    <tr>
                        <td>
                            ${l.item}
                            <br>
                            <small class="cat">${l.category}</small>
                        </td>

                        <td>${l.borrower}</td>
                        <td>${fmt(l.borrowed_at)}</td>
                        <td>${fmt(l.due_at)}</td>

                        <td>
                            <span class="pill ${s}">
                                ${s === 'returned'
                                    ? 'returned ' + fmt(l.returned_at)
                                    : s
                                }
                            </span>
                        </td>

                        ${ret ? `
                            <td>
                                ${l.returned_at
                                    ? ''
                                    : `<button class="btn" onclick="giveBack(${l.loan_id})">Return</button>`
                                }
                            </td>
                        ` : ''}
                    </tr>
                `;
            }).join('')}
        </table>
    `;
}

// BORROW ITEM
let pick;
const dlg = $('#dlg');

function ask(id) {
    pick = S.items.find(i => i.item_id == id);

    $('#dt').textContent = 'Borrow ' + pick.name;
    $('#dp').textContent =
        'Borrowing as ' + $('#who').selectedOptions[0].text;

    dlg.showModal();
}

$('#ok').onclick = async () => {
    dlg.close();

    try {
        await api('borrow', {
            user_id: uid(),
            item_id: pick.item_id,
            days: $('#days').value
        });

        toast('Borrowed! Return it on time.');

        await load();
    } catch (e) {
        toast(e.message, 1);
    }
};

// RETURN ITEM
async function giveBack(id) {
    try {
        await api('return', {
            loan_id: id
        });

        toast('Item returned. Thank you!');

        await load();
    } catch (e) {
        toast(e.message, 1);
    }
}

// ADD NEW ITEM
async function addItem() {
    const n = $('#an').value.trim();

    if (!n) return toast('Enter a name', 1);

    try {
        await api('add_item', {
            name: n,
            category: $('#ac').value
        });

        toast('Item added');

        await load();
    } catch (e) {
        toast(e.message, 1);
    }
}

// UPDATE MAINTENANCE STATUS
async function maint(id, st) {
    try {
        await api('set_status', {
            item_id: id,
            status: st
        });

        await load();
    } catch (e) {
        toast(e.message, 1);
    }
}

// NAVIGATION EVENTS
document.querySelectorAll('nav button').forEach(b => {
    b.onclick = () => {
        S.tab = b.dataset.t;
        render();
    };
});

$('#who').onchange = render;

// INITIALIZE APPLICATION
load().catch(e => {
    $('#view').innerHTML = `
        <div class="empty">
            Cannot reach the database: ${e.message}
            <br>
            Check config.php and that schema.sql is imported.
        </div>
    `;
});
