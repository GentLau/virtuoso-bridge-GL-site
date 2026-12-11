(function () {
  'use strict';

  const {
    byId,
    make,
    clear,
    requestJSON,
    toast,
  } = window.VBGLCommon;

  const CATEGORY_LABELS = {
    service: '服务',
    version: '版本',
    security: '安全',
  };
  const LEVEL_LABELS = {
    info: '信息',
    warning: '警告',
    critical: '严重',
  };
  const state = {
    items: [],
    loading: true,
    error: '',
  };

  if (window.location.hash) {
    window.history.replaceState(null, '', window.location.pathname);
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZoneName: 'short',
    }).format(date);
  }

  function isExpired(item) {
    if (!item.expires_at) return false;
    const expires = Date.parse(item.expires_at);
    return Number.isFinite(expires) && expires <= Date.now();
  }

  function categoryLabel(value) {
    return CATEGORY_LABELS[value] || value || '公告';
  }

  function levelLabel(value) {
    return LEVEL_LABELS[value] || value || '信息';
  }

  const renderMarkdown = window.VBGLAnnouncementBody;

  function renderState(code, title, detail, retry) {
    const wrapper = make('div', 'announcement-state');
    wrapper.append(
      make('span', 'announcement-empty-icon', code),
      make('strong', '', title),
      make('p', '', detail)
    );
    if (retry) {
      const button = make('button', 'btn btn-secondary', '重新读取');
      button.type = 'button';
      button.addEventListener('click', load);
      wrapper.appendChild(button);
    }
    return wrapper;
  }

  function renderCard(item) {
    const card = make('article', 'announcement-card level-' + item.level);
    card.id = item.id;

    const meta = make('span', 'announcement-meta');
    meta.append(
      make('span', 'announcement-badge', categoryLabel(item.category)),
      make('span', 'announcement-level level-' + item.level, levelLabel(item.level))
    );
    const published = make('time', '', formatDate(item.published_at));
    published.dateTime = item.published_at;
    meta.appendChild(published);
    if (item.expires_at) {
      const expires = make('time', '', '有效至 ' + formatDate(item.expires_at));
      expires.dateTime = item.expires_at;
      meta.appendChild(expires);
    }
    if (isExpired(item)) {
      meta.appendChild(make('span', 'announcement-badge announcement-expired', '已失效'));
    }

    const head = make('header', 'announcement-card-head');
    head.append(
      meta,
      make('h2', 'announcement-title', item.title)
    );

    const body = make('div', 'announcement-card-body');
    body.id = 'body-' + item.id;
    const markdown = make('div', 'announcement-markdown');
    renderMarkdown(markdown, item.body);
    body.appendChild(markdown);
    card.append(head, body);
    return card;
  }

  function renderFeed() {
    const target = byId('announcementFeed');
    clear(target);
    if (state.loading) {
      target.appendChild(renderState('…', '正在读取公告', '请稍候。'));
      return;
    }
    if (state.error) {
      target.appendChild(renderState('!', '公告读取失败', state.error, true));
      return;
    }
    const items = state.items;
    if (!items.length) {
      target.appendChild(renderState(
        '—',
        state.items.length ? '当前分类暂无公告' : '暂无公告',
        state.items.length ? '切换分类查看其他公告。' : '新的公告会显示在这里。'
      ));
      return;
    }
    items.forEach(function (item) {
      target.appendChild(renderCard(item));
    });
  }

  async function load() {
    state.loading = true;
    state.error = '';
    renderFeed();
    try {
      const res = await requestJSON('/virtuoso-bridge-GL-site/announcements/data', {
        headers: { Accept: 'application/json' },
      });
      const payload = (res && res.data) ? res.data : (res || {});
      state.items = Array.isArray(payload.items) ? payload.items : [];
      state.loading = false;
      renderFeed();
    } catch (error) {
      state.loading = false;
      state.error = error.message || '无法读取公告。';
      renderFeed();
      toast(state.error, 'error');
    }
  }

  load();
})();
