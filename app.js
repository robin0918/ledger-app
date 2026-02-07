// X 风格记账本 - 核心逻辑

// ========== 数据管理 ==========
const DataManager = {
    KEY: 'ledger_records',

    getAll() {
        const data = localStorage.getItem(this.KEY);
        return data ? JSON.parse(data) : [];
    },

    save(records) {
        localStorage.setItem(this.KEY, JSON.stringify(records));
    },

    add(record) {
        const records = this.getAll();
        record.id = Date.now().toString();
        record.createdAt = new Date().toISOString();
        records.unshift(record);
        this.save(records);
        return record;
    },

    delete(id) {
        const records = this.getAll();
        const filtered = records.filter(r => r.id !== id);
        this.save(filtered);
    },

    update(id, updates) {
        const records = this.getAll();
        const index = records.findIndex(r => r.id === id);
        if (index !== -1) {
            records[index] = { ...records[index], ...updates };
            this.save(records);
            return records[index];
        }
        return null;
    },

    getByMonth(year, month) {
        const records = this.getAll();
        return records.filter(r => {
            const date = new Date(r.date);
            return date.getFullYear() === year && date.getMonth() === month;
        });
    },

    getByDate(year, month, day) {
        const records = this.getAll();
        return records.filter(r => {
            const date = new Date(r.date);
            return date.getFullYear() === year && 
                   date.getMonth() === month && 
                   date.getDate() === day;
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
    editingId: null,

    init() {
        this.bindNavigation();
        this.bindForms();
        this.bindCalendar();
        this.bindModal();
        this.initDateInputs();
        this.loadHomePage();
    },

    bindNavigation() {
        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.addEventListener('click', () => {
                const page = btn.dataset.page;
                this.switchPage(page);
            });
        });

        document.getElementById('quickAddBtn').addEventListener('click', () => {
            this.openQuickModal();
        });
    },

    switchPage(page) {
        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.page === page);
        });
        document.querySelectorAll('.page').forEach(p => {
            p.classList.remove('active');
        });
        document.getElementById(`${page}Page`).classList.add('active');

        this.currentPage = page;

        switch(page) {
            case 'home':
                this.loadHomePage();
                break;
            case 'calendar':
                this.loadCalendarPage();
                break;
            case 'stats':
                this.loadStatsPage();
                break;
        }
    },

    bindForms() {
        // 主表单
        document.getElementById('addForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveRecord();
        });

        // 快速表单
        document.getElementById('quickForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveQuickRecord();
        });

        // 类型切换
        document.querySelectorAll('.type-selector .type-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.updateCategoryOptions(btn.closest('.type-selector').parentElement);
            });
        });
    },

    updateCategoryOptions(formGroup) {
        const typeBtns = formGroup.querySelectorAll('.type-btn');
        let isIncome = false;
        typeBtns.forEach(btn => {
            if (btn.classList.contains('active')) {
                isIncome = btn.dataset.type === 'income';
            }
            btn.classList.remove('active');
        });

        // 第二个按钮点击时设为 active
        typeBtns[isIncome ? 1 : 0].classList.add('active');

        const select = formGroup.querySelector('select');
        select.innerHTML = '';

        if (isIncome) {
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
    },

    initDateInputs() {
        const today = new Date().toISOString().split('T')[0];
        document.getElementById('date').value = today;
    },

    // ========== 首页 ==========
    loadHomePage() {
        this.updateMonthStats();
        this.renderRecordsList();
    },

    updateMonthStats() {
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth();
        const records = DataManager.getByMonth(year, month);

        let income = 0;
        let expense = 0;

        records.forEach(r => {
            if (r.type === 'income') {
                income += parseFloat(r.amount);
            } else {
                expense += parseFloat(r.amount);
            }
        });

        const balance = income - expense;

        document.getElementById('monthIncome').textContent = `¥${income.toLocaleString()}`;
        document.getElementById('monthExpense').textContent = `¥${expense.toLocaleString()}`;
        document.getElementById('monthBalance').textContent = `¥${balance.toLocaleString()}`;

        // 更新结余徽章
        const badge = document.getElementById('balanceBadge');
        if (balance >= 0) {
            badge.textContent = '良好';
            badge.style.background = 'rgba(0, 186, 124, 0.1)';
            badge.style.color = '#00ba7c';
        } else {
            badge.textContent = '注意';
            badge.style.background = 'rgba(244, 33, 46, 0.1)';
            badge.style.color = '#f4212e';
        }
    },

    renderRecordsList(searchTerm = '') {
        const records = DataManager.getAll();
        const container = document.getElementById('recordsList');

        let filtered = records;
        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            filtered = records.filter(r => 
                r.note.toLowerCase().includes(term) ||
                CategoryNames[r.category].includes(term)
            );
        }

        document.getElementById('recordCount').textContent = `${filtered.length} 笔`;

        if (filtered.length === 0) {
            container.innerHTML = `
                <div class="no-records" style="text-align: center; padding: 40px; color: var(--text-secondary);">
                    <p>暂无记录</p>
                    <p style="margin-top: 8px; font-size: 14px;">开始记第一笔吧！</p>
                </div>
            `;
            return;
        }

        container.innerHTML = filtered.slice(0, 20).map(r => `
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

        // 绑定删除事件
        container.querySelectorAll('.record-item').forEach(item => {
            item.addEventListener('click', () => {
                this.showDeleteModal(item.dataset.id);
            });
        });
    },

    formatDate(dateStr) {
        const date = new Date(dateStr);
        const now = new Date();
        const diff = now - date;

        if (diff < 86400000 && date.getDate() === now.getDate()) {
            return '今天';
        } else if (diff < 172800000 && date.getDate() === now.getDate() - 1) {
            return '昨天';
        } else {
            return `${date.getMonth() + 1}月${date.getDate()}日`;
        }
    },

    // ========== 记一笔 ==========
    saveRecord() {
        const form = document.getElementById('addForm');
        const type = form.querySelector('.type-btn.active').dataset.type;
        const amount = parseFloat(document.getElementById('amount').value);
        const category = document.getElementById('category').value;
        const date = document.getElementById('date').value;
        const note = document.getElementById('note').value;

        DataManager.add({
            type,
            amount,
            category,
            date,
            note
        });

        form.reset();
        this.initDateInputs();
        this.switchPage('home');
        this.showToast('记录已保存');
    },

    saveQuickRecord() {
        const modal = document.getElementById('quickModal');
        const type = modal.querySelector('.type-btn.active').dataset.type;
        const amount = parseFloat(document.getElementById('quickAmount').value);
        const note = document.getElementById('quickNote').value;
        const date = new Date().toISOString().split('T')[0];

        DataManager.add({
            type,
            amount,
            category: 'other',
            date,
            note
        });

        this.closeModal();
        this.loadHomePage();
        this.showToast('记录已保存');
    },

    // ========== 日历页面 ==========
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
        const statsYear = document.getElementById('statsYear');
        const statsMonth = document.getElementById('statsMonth');

        let options = '';
        for (let y = now.getFullYear() - 5; y <= now.getFullYear() + 1; y++) {
            options += `<option value="${y}" ${y === now.getFullYear() ? 'selected' : ''}>${y}</option>`;
        }
        yearSelect.innerHTML = options;
        statsYear.innerHTML = options;

        options = '';
        for (let m = 1; m <= 12; m++) {
            options += `<option value="${m}" ${m === now.getMonth() + 1 ? 'selected' : ''}>${m}</option>`;
        }
        monthSelect.innerHTML = options;
        statsMonth.innerHTML = options;
    },

    loadCalendarPage() {
        this.renderCalendar();
    },

    renderCalendar() {
        const year = this.currentMonth.getFullYear();
        const month = this.currentMonth.getMonth();

        document.getElementById('calendarTitle').textContent = `${year}年${month + 1}月`;

        // 获取当月所有日期的记录
        const records = DataManager.getByMonth(year, month);
        const dayStats = {};
        records.forEach(r => {
            const day = new Date(r.date).getDate();
            if (!dayStats[day]) dayStats[day] = { income: 0, expense: 0 };
            if (r.type === 'income') dayStats[day].income += parseFloat(r.amount);
            else dayStats[day].expense += parseFloat(r.amount);
        });

        // 生成日历
        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const daysInPrevMonth = new Date(year, month, 0).getDate();

        let html = '';
        let dayCount = 1;
        let prevDayCount = daysInPrevMonth - firstDay + 1;

        // 上月日期
        for (let i = 0; i < firstDay; i++) {
            html += `<div class="calendar-day other-month">${prevDayCount}</div>`;
            prevDayCount++;
        }

        // 当月日期
        const today = new Date();
        for (let d = 1; d <= daysInMonth; d++) {
            const isToday = today.getFullYear() === year && 
                           today.getMonth() === month && 
                           today.getDate() === d;
            const stats = dayStats[d] || {};
            let classes = 'calendar-day';
            if (isToday) classes += ' today';
            if (stats.income || stats.expense) {
                classes += stats.income > stats.expense ? ' income-day' : ' expense-day';
            }

            html += `
                <div class="${classes}" data-day="${d}">
                    ${d}
                    ${(stats.income || stats.expense) ? `
                        <span class="day-amount">${stats.income > 0 ? '+' : '-'}${Math.abs((stats.income || 0) - (stats.expense || 0)).toFixed(0)}</span>
                    ` : ''}
                </div>
            `;
            dayCount++;
        }

        // 下月日期
        const remaining = 42 - firstDay - daysInMonth;
        for (let d = 1; d <= remaining; d++) {
            html += `<div class="calendar-day other-month">${d}</div>`;
        }

        document.getElementById('calendarDays').innerHTML = html;

        // 绑定日期点击
        document.querySelectorAll('.calendar-day:not(.other-month)').forEach(day => {
            day.addEventListener('click', () => {
                this.showDayDetail(year, month, parseInt(day.dataset.day));
            });
        });
    },

    showDayDetail(year, month, day) {
        const records = DataManager.getByDate(year, month, day);
        let income = 0, expense = 0;
        records.forEach(r => {
            if (r.type === 'income') income += parseFloat(r.amount);
            else expense += parseFloat(r.amount);
        });

        const statsDiv = document.getElementById('calendarStats');
        statsDiv.innerHTML = `
            <div style="display: flex; justify-content: space-between; margin-bottom: 12px;">
                <span style="color: var(--text-secondary);">${year}年${month + 1}月${day}日</span>
                <span style="color: var(--accent-green);">+${income.toFixed(2)}</span>
                <span style="color: var(--text-secondary);">-</span>
                <span style="color: var(--accent-red);">${expense.toFixed(2)}</span>
            </div>
            <div style="font-size: 18px; font-weight: 700;">
                结余: ¥${(income - expense).toFixed(2)}
            </div>
            <div style="margin-top: 12px; font-size: 14px; color: var(--text-secondary);">
                ${records.length} 笔记录
            </div>
        `;
    },

    // ========== 统计页面 ==========
    loadStatsPage() {
        this.renderExpenseChart();
        this.renderCategoryBreakdown();
    },

    renderExpenseChart() {
        const now = new Date();
        const year = parseInt(document.getElementById('statsYear').value);
        const month = parseInt(document.getElementById('statsMonth').value) - 1;

        const records = DataManager.getByMonth(year, month);
        
        // 按分类汇总
        const categoryTotals = {};
        records.forEach(r => {
            if (r.type === 'expense') {
                if (!categoryTotals[r.category]) {
                    categoryTotals[r.category] = 0;
                }
                categoryTotals[r.category] += parseFloat(r.amount);
            }
        });

        const ctx = document.getElementById('expenseChart').getContext('2d');
        
        if (window.expenseChart instanceof Chart) {
            window.expenseChart.destroy();
        }

        const labels = Object.keys(categoryTotals).map(k => CategoryNames[k]);
        const data = Object.values(categoryTotals);
        const colors = [
            '#f4212e', '#ff7a00', '#ffd400', '#00ba7c', 
            '#1d9bf0', '#7856ff', '#7856ff', '#f4212e'
        ];

        window.expenseChart = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels,
                datasets: [{
                    data,
                    backgroundColor: colors.slice(0, data.length),
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            color: '#e7e9ea',
                            padding: 16,
                            usePointStyle: true
                        }
                    }
                }
            }
        });
    },

    renderCategoryBreakdown() {
        const year = parseInt(document.getElementById('statsYear').value);
        const month = parseInt(document.getElementById('statsMonth').value) - 1;

        const records = DataManager.getByMonth(year, month);
        
        let total = 0;
        const categoryTotals = {};
        records.forEach(r => {
            if (r.type === 'expense') {
                if (!categoryTotals[r.category]) {
                    categoryTotals[r.category] = 0;
                }
                categoryTotals[r.category] += parseFloat(r.amount);
                total += parseFloat(r.amount);
            }
        });

        const container = document.getElementById('categoryBreakdown');
        
        if (total === 0) {
            container.innerHTML = '<p style="text-align: center; color: var(--text-secondary); padding: 40px;">本月无支出记录</p>';
            return;
        }

        const colors = {
            food: '#f4212e',
            transport: '#ff7a00',
            shopping: '#ffd400',
            entertainment: '#00ba7c',
            utilities: '#1d9bf0',
            rent: '#7856ff',
            other: '#71767b'
        };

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
                            <div class="category-bar">
                                <div class="category-bar-fill" style="width: ${percent}%; background: ${colors[cat] || '#71767b'};"></div>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
    },

    // ========== 弹窗 ==========
    openQuickModal() {
        document.getElementById('quickModal').classList.add('active');
        document.getElementById('quickAmount').focus();
    },

    closeModal() {
        document.querySelectorAll('.modal').forEach(m => m.classList.remove('active'));
        document.getElementById('quickForm').reset();
    },

    showDeleteModal(id) {
        this.editingId = id;
        document.getElementById('deleteModal').classList.add('active');
    },

    deleteRecord() {
        if (this.editingId) {
            DataManager.delete(this.editingId);
            this.editingId = null;
            this.closeModal();
            this.loadHomePage();
            this.showToast('记录已删除');
        }
    },

    bindModal() {
        document.getElementById('closeModal').addEventListener('click', () => this.closeModal());
        document.getElementById('cancelDelete').addEventListener('click', () => this.closeModal());
        document.getElementById('confirmDelete').addEventListener('click', () => this.deleteRecord());

        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) this.closeModal();
            });
        });
    },

    showToast(message) {
        const toast = document.createElement('div');
        toast.style.cssText = `
            position: fixed;
            bottom: 100px;
            left: 50%;
            transform: translateX(-50%);
            background: var(--accent-green);
            color: white;
            padding: 12px 24px;
            border-radius: 9999px;
            font-weight: 600;
            z-index: 2000;
            animation: fadeIn 0.3s;
        `;
        toast.textContent = message;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 2000);
    }
};

// ========== 搜索功能 ==========
document.getElementById('searchInput').addEventListener('input', (e) => {
    UIManager.renderRecordsList(e.target.value);
});

// ========== 统计页面筛选变化 ==========
document.getElementById('statsYear').addEventListener('change', () => {
    UIManager.renderExpenseChart();
    UIManager.renderCategoryBreakdown();
});

document.getElementById('statsMonth').addEventListener('change', () => {
    UIManager.renderExpenseChart();
    UIManager.renderCategoryBreakdown();
});

// ========== 初始化 ==========
document.addEventListener('DOMContentLoaded', () => {
    UIManager.init();
});
