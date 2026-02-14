// X 风格记账本 - 核心逻辑

// ========== 数据管理 ==========
const API_URL = 'http://localhost:8080';

async function fetchAPI(path, options = {}) {
    try {
        const response = await fetch(`${API_URL}${path}`, {
            ...options,
            headers: { 'Content-Type': 'application/json', ...options.headers }
        });
        if (response.ok) return await response.json();
    } catch (e) {
        console.log('API 不可用，使用本地存储');
    }
    return null;
}

const DataManager = {
    KEY: 'ledger_records',

    async getAll() {
        // 优先从 API 读取
        const data = await fetchAPI('/api/data');
        if (data) {
            localStorage.setItem(this.KEY, JSON.stringify(data));
            return data;
        }
        
        // Fallback 到 localStorage
        const local = localStorage.getItem(this.KEY);
        return local ? JSON.parse(local) : [];
    },

    async add(record) {
        const records = await this.getAll();
        record.id = Date.now().toString();
        record.createdAt = new Date().toISOString();
        records.unshift(record);
        
        // 保存到 localStorage
        localStorage.setItem(this.KEY, JSON.stringify(records));
        
        // 同步到服务器
        await fetchAPI('/api/add', {
            method: 'POST',
            body: JSON.stringify(record)
        });
        
        return record;
    },

    async delete(id) {
        const records = await this.getAll();
        const filtered = records.filter(r => r.id !== id);
        localStorage.setItem(this.KEY, JSON.stringify(filtered));
        await fetchAPI('/api/delete', {
            method: 'POST',
            body: JSON.stringify({ id })
        });
    },

    async getByMonth(year, month) {
        const records = await this.getAll();
        return records.filter(r => {
            const date = new Date(r.date);
            return date.getFullYear() === year && date.getMonth() === month;
        });
    }
};

// ========== 分类图标映射 ==========
const CategoryIcons = {
    food: '🍔',
    transport: '🚗',
    shopping: '🛍️',
    entertainment: '🎮',
    utilities: '💡',
    rent: '🏠',
    salary: '💼',
    bonus: '🎁',
    investment: '📈',
    other: '📦'
};

const CategoryNames = {
    food: '餐饮',
    transport: '交通',
    shopping: '购物',
    entertainment: '娱乐',
    utilities: '水电费',
    rent: '房租',
    salary: '工资',
    bonus: '奖金',
    investment: '投资',
    other: '其他'
};

// ========== UI 管理 ==========
const UIManager = {
    currentPage: 'home',
    currentMonth: new Date(),

    init() {
        this.bindNavigation();
        this.bindForms();
        this.bindCalendar();
        this.bindModal();
        this.initDateInputs();
        this.loadHomePage();
        
        // 绑定快速记一笔按钮
        document.getElementById('quickAddBtn').addEventListener('click', () => {
            this.openQuickModal();
        });
        
        // 每5秒自动刷新数据
        setInterval(() => this.loadHomePage(), 5000);
    },

    bindNavigation() {
        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.addEventListener('click', () => {
                this.switchPage(btn.dataset.page);
            });
        });
    },

    switchPage(page) {
        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.page === page);
        });
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        document.getElementById(`${page}Page`).classList.add('active');
        this.currentPage = page;

        if (page === 'home') this.loadHomePage();
        else if (page === 'calendar') this.renderCalendar();
        else if (page === 'stats') this.loadStatsPage();
    },

    bindForms() {
        // 主表单
        document.getElementById('addForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const type = document.querySelector('#addPage .type-btn.active').dataset.type;
            const record = {
                type,
                amount: parseFloat(document.getElementById('amount').value),
                category: document.getElementById('category').value,
                date: document.getElementById('date').value,
                note: document.getElementById('note').value
            };
            await DataManager.add(record);
            document.getElementById('addForm').reset();
            this.initDateInputs();
            this.switchPage('home');
            this.showToast('记录已保存');
        });

        // 快速表单
        document.getElementById('quickForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const type = document.querySelector('#quickModal .type-btn.active').dataset.type;
            const record = {
                type,
                amount: parseFloat(document.getElementById('quickAmount').value),
                category: 'other',
                date: new Date().toISOString().split('T')[0],
                note: document.getElementById('quickNote').value
            };
            await DataManager.add(record);
            this.closeModal();
            this.loadHomePage();
            this.showToast('记录已保存');
        });

        // 类型切换
        document.querySelectorAll('.type-selector, .quick-type-selector').forEach(selector => {
            selector.querySelectorAll('.type-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    selector.querySelectorAll('.type-btn').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    
                    // 更新分类选项
                    const form = selector.closest('form') || selector.closest('.modal-content');
                    if (form) {
                        const select = form.querySelector('select');
                        if (select) {
                            if (btn.dataset.type === 'income') {
                                select.innerHTML = `
                                    <option value="salary">💼 工资</option>
                                    <option value="bonus">🎁 奖金</option>
                                    <option value="investment">📈 投资</option>
                                    <option value="other">📦 其他</option>
                                `;
                            } else {
                                select.innerHTML = `
                                    <option value="food">🍔 餐饮</option>
                                    <option value="transport">🚗 交通</option>
                                    <option value="shopping">🛍️ 购物</option>
                                    <option value="entertainment">🎮 娱乐</option>
                                    <option value="utilities">💡 水电费</option>
                                    <option value="rent">🏠 房租</option>
                                    <option value="other">📦 其他</option>
                                `;
                            }
                        }
                    }
                });
            });
        });
    },

    initDateInputs() {
        document.getElementById('date').value = new Date().toISOString().split('T')[0];
    },

    async loadHomePage() {
        await this.updateMonthStats();
        await this.renderRecordsList();
    },

    async updateMonthStats() {
        const now = new Date();
        const records = await DataManager.getByMonth(now.getFullYear(), now.getMonth());
        
        let income = 0, expense = 0;
        records.forEach(r => {
            if (r.type === 'income') income += parseFloat(r.amount);
            else expense += parseFloat(r.amount);
        });

        const balance = income - expense;

        document.getElementById('monthIncome').textContent = `¥${income.toLocaleString()}`;
        document.getElementById('monthExpense').textContent = `¥${expense.toLocaleString()}`;
        document.getElementById('monthBalance').textContent = `¥${balance.toLocaleString()}`;

        const badge = document.getElementById('balanceBadge');
        if (balance >= 0) {
            badge.textContent = '良好';
            badge.style.cssText = 'background: rgba(0, 186, 124, 0.1); color: #00ba7c;';
        } else {
            badge.textContent = '注意';
            badge.style.cssText = 'background: rgba(244, 33, 46, 0.1); color: #f4212e;';
        }
    },

    async renderRecordsList() {
        const records = await DataManager.getAll();
        const container = document.getElementById('recordsList');
        document.getElementById('recordCount').textContent = `${records.length} 笔`;

        if (records.length === 0) {
            container.innerHTML = `
                <div style="text-align: center; padding: 40px; color: var(--text-secondary);">
                    <p>暂无记录</p>
                    <p style="margin-top: 8px; font-size: 14px;">开始记第一笔吧！</p>
                </div>
            `;
            return;
        }

        container.innerHTML = records.slice(0, 20).map(r => `
            <div class="record-item" data-id="${r.id}">
                <div class="record-left">
                    <span class="record-icon">${CategoryIcons[r.category] || '📦'}</span>
                    <div class="record-info">
                        <span class="record-category">${CategoryNames[r.category] || r.category}</span>
                        <span class="record-note">${r.note || '-'}</span>
                        <span class="record-date">${this.formatDate(r.date)}</span>
                    </div>
                </div>
                <span class="record-amount ${r.type}">
                    ${r.type === 'income' ? '+' : '-'}¥${parseFloat(r.amount).toLocaleString()}
                </span>
            </div>
        `).join('');

        container.querySelectorAll('.record-item').forEach(item => {
            item.addEventListener('click', () => {
                this.showDeleteModal(item.dataset.id);
            });
        });
    },

    formatDate(dateStr) {
        const date = new Date(dateStr);
        const now = new Date();
        if (date.toDateString() === now.toDateString()) return '今天';
        if (date.toDateString() === new Date(now - 86400000).toDateString()) return '昨天';
        return `${date.getMonth() + 1}月${date.getDate()}日`;
    },

    bindCalendar() {
        this.initJumpSelects();

        document.getElementById('prevMonth').addEventListener('click', () => {
            this.currentMonth.setMonth(this.currentMonth.getMonth() - 1);
            this.renderCalendar();
        });

        document.getElementById('nextMonth').addEventListener('click', () => {
            this.currentMonth.setMonth(this.currentMonth.getMonth() + 1);
            this.renderCalendar();
        });

        document.getElementById('jumpBtn').addEventListener('click', () => {
            const year = parseInt(document.getElementById('jumpYear').value);
            const month = parseInt(document.getElementById('jumpMonth').value) - 1;
            this.currentMonth = new Date(year, month, 1);
            this.renderCalendar();
        });
    },

    initJumpSelects() {
        const now = new Date();
        const yearSelect = document.getElementById('jumpYear');
        const monthSelect = document.getElementById('jumpMonth');

        yearSelect.innerHTML = '';
        monthSelect.innerHTML = '';
        
        for (let y = now.getFullYear() - 5; y <= now.getFullYear() + 1; y++) {
            yearSelect.innerHTML += `<option value="${y}" ${y === now.getFullYear() ? 'selected' : ''}>${y}</option>`;
        }
        for (let m = 1; m <= 12; m++) {
            monthSelect.innerHTML += `<option value="${m}" ${m === now.getMonth() + 1 ? 'selected' : ''}>${m}</option>`;
        }
    },

    async renderCalendar() {
        const year = this.currentMonth.getFullYear();
        const month = this.currentMonth.getMonth();
        document.getElementById('calendarTitle').textContent = `${year}年${month + 1}月`;

        const records = await DataManager.getByMonth(year, month);
        const dayStats = {};
        records.forEach(r => {
            const day = new Date(r.date).getDate();
            if (!dayStats[day]) dayStats[day] = { income: 0, expense: 0 };
            if (r.type === 'income') dayStats[day].income += parseFloat(r.amount);
            else dayStats[day].expense += parseFloat(r.amount);
        });

        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        let html = '';
        for (let i = 0; i < firstDay; i++) {
            html += `<div class="calendar-day other-month"></div>`;
        }

        const today = new Date();
        for (let d = 1; d <= daysInMonth; d++) {
            const isToday = today.getFullYear() === year && today.getMonth() === month && today.getDate() === d;
            const stats = dayStats[d] || {};
            let classes = 'calendar-day';
            if (isToday) classes += ' today';
            if (stats.income || stats.expense) classes += stats.income > stats.expense ? ' income-day' : ' expense-day';

            html += `<div class="${classes}" data-day="${d}">${d}</div>`;
        }

        document.getElementById('calendarDays').innerHTML = html;
    },

    bindModal() {
        document.getElementById('closeQuickModal').addEventListener('click', () => this.closeModal());
        document.getElementById('cancelDelete').addEventListener('click', () => this.closeModal());
        document.getElementById('confirmDelete').addEventListener('click', async () => {
            if (this.deleteId) {
                await DataManager.delete(this.deleteId);
                this.deleteId = null;
                this.closeModal();
                this.loadHomePage();
                this.showToast('记录已删除');
            }
        });
        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => { if (e.target === modal) this.closeModal(); });
        });
    },

    async loadStatsPage() {
        await this.renderExpenseChart();
        await this.renderCategoryBreakdown();
    },

    async renderExpenseChart() {
        const now = new Date();
        const year = parseInt(document.getElementById('statsYear').value);
        const month = parseInt(document.getElementById('statsMonth').value) - 1;

        const records = await DataManager.getByMonth(year, month);
        const categoryTotals = {};
        records.filter(r => r.type === 'expense').forEach(r => {
            categoryTotals[r.category] = (categoryTotals[r.category] || 0) + parseFloat(r.amount);
        });

        const ctx = document.getElementById('expenseChart').getContext('2d');
        if (window.expenseChart instanceof Chart) window.expenseChart.destroy();

        const colors = ['#f4212e', '#ff7a00', '#ffd400', '#00ba7c', '#1d9bf0', '#7856ff'];
        
        window.expenseChart = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: Object.keys(categoryTotals).map(k => CategoryNames[k]),
                datasets: [{
                    data: Object.values(categoryTotals),
                    backgroundColor: colors.slice(0, Object.keys(categoryTotals).length),
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { color: '#e7e9ea', padding: 16, usePointStyle: true }
                    }
                }
            }
        });
    },

    async renderCategoryBreakdown() {
        const year = parseInt(document.getElementById('statsYear').value);
        const month = parseInt(document.getElementById('statsMonth').value) - 1;
        const records = await DataManager.getByMonth(year, month);

        let total = 0;
        const categoryTotals = {};
        records.filter(r => r.type === 'expense').forEach(r => {
            categoryTotals[r.category] = (categoryTotals[r.category] || 0) + parseFloat(r.amount);
            total += parseFloat(r.amount);
        });

        const container = document.getElementById('categoryBreakdown');
        if (total === 0) {
            container.innerHTML = '<p style="text-align: center; color: var(--text-secondary); padding: 40px;">本月无支出记录</p>';
            return;
        }

        const colors = { food: '#f4212e', transport: '#ff7a00', shopping: '#ffd400', entertainment: '#00ba7c', utilities: '#1d9bf0', rent: '#7856ff', other: '#71767b' };

        container.innerHTML = Object.entries(categoryTotals)
            .sort((a, b) => b[1] - a[1])
            .map(([cat, amount]) => {
                const percent = ((amount / total) * 100).toFixed(1);
                return `
                    <div class="category-item">
                        <div class="category-left">
                            <span class="category-icon">${CategoryIcons[cat]}</span>
                            <div>
                                <div class="category-name">${CategoryNames[cat]}</div>
                                <div class="category-percent">${percent}%</div>
                            </div>
                        </div>
                        <div class="category-right">
                            <div class="category-amount">¥${amount.toLocaleString()}</div>
                            <div class="category-bar"><div class="category-bar-fill" style="width: ${percent}%; background: ${colors[cat]};"></div></div>
                        </div>
                    </div>
                `;
            }).join('');
    },

    openQuickModal() {
        document.getElementById('quickModal').classList.add('active');
        document.getElementById('quickAmount').focus();
    },

    closeModal() {
        document.querySelectorAll('.modal').forEach(m => m.classList.remove('active'));
    },

    deleteId: null,
    showDeleteModal(id) { this.deleteId = id; document.getElementById('deleteModal').classList.add('active'); },

    showToast(message) {
        const toast = document.createElement('div');
        toast.style.cssText = 'position: fixed; bottom: 100px; left: 50%; transform: translateX(-50%); background: var(--accent-green); color: white; padding: 12px 24px; border-radius: 9999px; font-weight: 600; z-index: 2000; animation: fadeIn 0.3s;';
        toast.textContent = message;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 2000);
    }
};

// 搜索功能
document.getElementById('searchInput').addEventListener('input', async (e) => {
    const records = await DataManager.getAll();
    const term = e.target.value.toLowerCase();
    const filtered = records.filter(r => r.note.toLowerCase().includes(term) || CategoryNames[r.category].includes(term));
    
    const container = document.getElementById('recordsList');
    document.getElementById('recordCount').textContent = `${filtered.length} 笔`;
    
    container.innerHTML = filtered.slice(0, 20).map(r => `
        <div class="record-item" data-id="${r.id}">
            <div class="record-left">
                <span class="record-icon">${CategoryIcons[r.category]}</span>
                <div class="record-info">
                    <span class="record-category">${CategoryNames[r.category]}</span>
                    <span class="record-note">${r.note}</span>
                </div>
            </div>
            <span class="record-amount ${r.type}">${r.type === 'income' ? '+' : '-'}¥${parseFloat(r.amount).toLocaleString()}</span>
        </div>
    `).join('');
});

// 统计筛选
['statsYear', 'statsMonth'].forEach(id => {
    document.getElementById(id).addEventListener('change', () => UIManager.loadStatsPage());
});

// 初始化
document.addEventListener('DOMContentLoaded', () => UIManager.init());
