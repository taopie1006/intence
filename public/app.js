/* Intence 前端：清单驱动的菜单 + 已接通数据类型的增删改 */
import { renderMarkdown } from './md.js';
window.renderMarkdown = renderMarkdown;

const GROUP_ORDER = ['当前项目', '内容', '外观', '系统'];
const GROUP_ORDER_EN = ['Current project', 'Content', 'Appearance', 'System'];
const EDITOR_DENIED = new Set([
  'config-site', 'appearance-style', 'appearance-header', 'appearance-footer', 'appearance-blocks',
  'content-tools', 'content-affiliate', 'content-types', 'system-redirects', 'system-users',
]);

const I18N = {
  zh: {
    brand: 'Intence', project: '当前项目', currentProject: '青松跨境B2C',
    overview: '概览', siteInfo: '站点信息', recentArticles: '最近文章', quickEntry: '快捷入口',
    articles: '文章', pages: '页面', media: '媒体库', taxonomy: '分类', users: '用户',
    ovArticlesSub: '其中 {n} 篇已发布', ovScheduledSub: '等待自动发布', ovPagesSub: '静态页面',
    ovMediaSub: '上传目录图片', ovNoArticles: '还没有文章，从「文章」新建一篇。',
    connected: '已接入数据', notConnected: '未接入数据',
    visits: '访客统计', visitors: '访客数', views: '浏览量', visitDays: '最近 30 天',
    visitSources: '来源分类', visitReferrers: '来源站点', visitPages: '页面浏览量', visitDirect: '直接访问',
    visitPeriod: '时段', visitPeriodToday: '今天', visitPeriodYesterday: '昨天', visitPeriod7: '近 7 天', visitPeriod14: '近 14 天', visitPeriodMonth: '本月',
    visitDetailPartial: '明细从按天统计上线后开始记录，较早浏览只有总量。',
    visitAdminIps: '统计排除 IP', visitAdminIpsHint: '后台登录过的 IP 自动排除；云端抓取器可手填网段（如 43.172.0.0/16）。同一 NAT 下的真人访问也会被一并排除，误伤时移除即可。',
    visitAdminIpsAdd: '添加 IP / 网段', visitAdminIpsEmpty: '还没有排除规则。', visitAdminIpsRemove: '移除',
    visitSourcesTitle: '来源', visitClear: '清空访问数据', visitClearShort: '清空',
    visitClearConfirm: '清空本项目的全部访客统计（访客数、浏览量、来源站点、页面浏览量）？排除 IP 名单会保留，操作不可撤销。',
    visitClearDone: '已清空：{visitors} 位访客 · {views} 次浏览',
    visitClearHint: '清空后前台继续从 0 累计；只影响当前项目，排除 IP 名单保留。',
    updateCheck: '检查更新', updateAvailable: '发现新版本', updateUpToDate: '已是最新版本',
    updateCurrent: '当前版本', updateLatest: '最新版本', updatePublished: '发布时间', updateNotes: '更新说明',
    updateView: '查看更新', updateForce: '重新检查', updateChecking: '正在检查…', updateFail: '检查失败',
    updateOpenRelease: '打开 Release 页面', updateCmd: '手动升级命令',
    updateEntry: '后台入口', updateEntryHint: '改入口要同时改安装目录 .env 的 BASE_PATH 和反向代理规则，再重启服务；后台里不能直接改，否则代理不会跟着变。',
    updateCmdHint: '在主机以 root 执行；只替换后台程序，不会改动 data/ 里的站点数据。',
    updateAuto: '自动更新（默认关闭）',
    updateAutoHint: '开启后由主机定时任务检查并升级；需先在主机安装 scripts/self-update.sh 并配置 cron。设置保存在安装目录，升级版本不会丢。',
    updateAutoSaved: '自动更新设置已保存',
    updateApply: '立即升级', updateApplying: '正在升级…', updateApplyConfirm: '确定升级到 v{version}？升级期间后台会重启几秒，正在编辑的内容请先保存。',
    updateApplyHint: '由主机 root 通道执行：先备份数据，装完做健康检查，失败自动回滚。',
    updateChannelMissing: '主机还没装一键升级通道，可用下面的命令手工升级。',
    updateRestarting: '服务正在重启，等待新版本上线…', updateApplyDone: '已升级到 v{version}',
    updateApplyFailed: '升级失败：{error}', updateRolledBack: '已回滚到 v{version}', updateRefresh: '刷新页面',
    updateFromTo: 'v{from} → v{to}', updateWaiting: '已提交升级请求，等待主机执行…', updateUpgradeTitle: '升级',
    visitSearch: '搜索引擎', visitSocial: '社交媒体', visitOther: '其他网站',
    visitNoData: '还没有访客数据，前台页面加载后会自动记录。',
    visitsHint: '数据来自前台页面埋点，只统计站点页面（不含后台）；访客按浏览器本地标识去重，属于近似值。',
    codes: '代码统计', codeStats: '统计脚本', codeHead: '头部代码', codeBody: '底部脚本',
    codeStatsHint: '整段粘贴统计脚本（如 GA / GTM / 百度统计），原样输出到页面 head。保存后到概览点「发布到前台」生效。',
    codeHeadHint: '原样输出到 head，可放 meta / link / script 等。保存并发布后生效。',
    codeBodyHint: '原样输出到 body 末尾，可放需要放在页面底部的脚本。保存并发布后生效。',
    codeSaved: '代码已保存，发布到前台后生效',
    selectItem: '从左边选一项', selectHint: '已接通的数据类型可以在这里直接增删改，保存写回数据文件。',
    loading: '加载中…', save: '保存', saved: '已保存', saving: '保存中…',
    add: '新增', delete: '删除', edit: '编辑', cancel: '取消', confirm: '确认',
    target: '来源', fields: '字段', slugTip: '内部标识，用于定位与直达链接',
    // 文章
    newArticle: '新建文章', refresh: '刷新', filterTitleSlug: '筛选标题或 slug',
    saveLocal: '保存', saveDraft: '存草稿', draftSaved: '草稿已保存', scheduledSaved: '已预约，到点自动发布',
    schedulePublish: '定时发布', scheduleOn: '已预约：到 pubDate 时自动发布（需主机 cron 调用 publish-due）', scheduleOff: '不预约：发布按钮立即生效',
    publish: '发布', update: '更新', savedLocal: '已保存到本地（前台即时生效）',
    publishSite: '发布到前台', publishSiteHint: '提交已保存的内容到 GitHub，CI 构建后约 2–4 分钟生效',
    publishSiteConfirm: '将当前后台内容提交到 GitHub 并触发前台构建？',
    publishingSite: '发布中…', publishNoChanges: '没有待发布的内容，前台已是最新。',
    publishedSite: '已提交 {n} 个文件：{sha}。CI 构建后约 2–4 分钟生效。',
    backList: '返回列表', source: '源码', preview: '预览',
    articleTitle: '标题', articleSlug: 'slug（即 URL）', slugHint: '按标题生成',
    description: '摘要（留空自动取正文前 120 字）', image: '封面图路径（可空）',
    body: '正文 Markdown（不含 frontmatter）', pubDate: '发布时间（UTC+8）', updatedDate: '更新时间（可空）',
    category: '主类目', categories: '附加类目', tags: '标签（逗号分隔）',
    selectCategory: '选择类目…', searchCategory: '输入关键字筛选类目…', noCategoryMatch: '无匹配类目',
    selectedCategories: '已选附加类目', removeCategory: '移除',
    keywords: '关键词（逗号分隔）', author: '作者', seoTitle: 'SEO 标题（可空）',
    canonical: '自定义 canonical（可空）', canonicalHint: '填完整地址，留空则用文章默认网址', noindex: 'noindex（输出 noindex,follow）',
    sidebar: '显示侧栏', draftFlag: '存为草稿（不生成前台页面）',
    status: '状态', statePublished: '已发布', stateDraft: '草稿', stateLocal: '本地', stateScheduled: '已预约',
    hasDraft: '有草稿', noArticles: '没有文章', genSlug: '按标题生成',
    modeLocalHint: '本地模式：保存即写入项目 md 文件，前台 pnpm dev 即时生效，不走 GitHub。',
    modeGithubHint: '线上模式：保存草稿后点「发布」提交 GitHub，CI 构建后约 2–4 分钟生效。',
    modeLocalShort: '本地即时生效', modeGithubShort: 'GitHub 提交发布', modeD1Short: 'D1 数据源',
    importMd: '导入 MD', uploadCover: '上传…', insertImage: '插入图片',
    bodyPlaceholder: '正文 Markdown。可 Ctrl+V 粘贴截图 / 拖入图片文件（自动压缩上传）；粘贴整篇含 frontmatter 的 md 会自动拆到表单',
    importMdFail: '解析 md 失败：', importMdConfirm: '当前内容未保存，导入会覆盖，确定吗？',
    // 优惠活动
    dealId: 'ID', dealCampaign: '活动方', dealCoupon: '优惠码', dealStart: '开始日期', dealEnd: '截止日期',
    dealImage: '图片', dealDateHint: '日期格式 2026-11-23，截止可空 = 长期有效',
    importFile: '导入文件', imported: '导入', dealImportHint: '粘贴 CSV 或 JSON（id / title / link 必填），按 ID 合并、不删已有条目；写的是生成 JSON，源 CSV 也要同步改',
    prodImportHint: '粘贴 CSV（含 slug 列）或 JSON 数组，按 slug 合并、不删已有产品',
    dealsReadOnlyHint: '只读：优惠数据由 CSV 生成，后台不做逐条编辑',
    csvEmpty: 'CSV 是空的',
    // 工具目录（tools.ts）
    toolName: '名称', toolTagline: '一句话简介', toolPrice: '起价', toolFree: '免费额度',
    toolCats: '分类', toolIcon: '图标', toolHref: '主链接', toolHrefType: '链接性质', toolAffiliate: '联盟短链',
    toolCatsHint: '多个分类用逗号分隔', toolSaved: '已写回 tools.ts，前台 pnpm dev 即时生效',
    toolAffiliateHint: '联盟短链：首页精选位展示这个工具时，点击优先跳 /goto/<slug>/ 联盟链接；留空则跳上面的主链接。',
    toolLinks: '链接设置', toolOfficial: '官方链接', toolAffiliateUrl: '联盟链接', toolReviewUrl: '本站点评页面',
    toolActive: '前台生效链接', toolLinkHint: '三条链接分别独立保存；前台工具卡片只使用「前台生效链接」选中的那一条，另外两条留作备用。',
    toolLinkEmpty: '「{type}」还没有填写链接，不能设为前台生效', toolLinkUrlBad: '链接格式不对：{url}',
    toolOfficialShort: '官方链接', toolAffiliateShort: '联盟链接', toolReviewShort: '本站点评',
    toolReviewHint: '站内点评文章的路径，例如 /wordpress-com-review/',
    toolAffiliateUrlHint: '可以直接填联盟完整链接，也可以填 /goto/<slug>/ 短链。', toolAffiliatePh: 'https://… 或 /goto/<slug>/',
    toolActiveHint: '保存时会把选中的链接写进工具卡片的 href，前台只跳这一条。',
    dealTime: '有效期', dealDetail: '优惠详情', dealNew: '新增优惠', dealContentHint: '说明里的 | 表示换行（CSV 约定）',
    catAddForm: '添加新类目', catEditForm: '编辑类目', catCancelEdit: '取消编辑',
    catAdvanced: '高级：旧地址 / 曾用名（可空）', catArticles: '文章数', catChildShort: '+ 子类',
    tagAddForm: '添加新标签', tagEditForm: '编辑标签',
    productDetail: '产品详情', productMain: '基本信息', productContent: '内容', productMedia: '链接与图片',
    productPlatform: '平台', productShort: '简介', productDescription: '详细描述', productOfficialUrl: '官网链接',
    productKeepHint: '详情块、图库、规格、原价等字段原样保留，不在这个页面编辑。',
    productMore: '更多字段', productJsonBad: '{key} 的 JSON 格式不对', productAllFields: '全部字段都可在详情里改；保存写回产品文件。',
    linkCopy: '复制', copyDone: '已复制',
    // 分类（类目树 + 标签）
    catTree: '类目', catTags: '标签', catName: '类目名称', catSlug: 'slug', catDesc: '描述',
    catLegacy: '旧地址（301）', catAliases: '曾用标识', catLegacyAliases: '旧标识（迁移用）',
    catParent: '上级类目', catTopLevel: '（顶层）',
    catPath: '层级路径', catAdd: '新增类目', catAddChild: '加子类目', catMoveUp: '上移', catMoveDown: '下移',
    catDeleteConfirm: '确定删除这个类目及其所有子类目？已有文章引用它的话要先改文章里的分类。',
    catSaved: '已写回 categories.ts，点选控件同步更新',
    tagAdd: '新增标签', tagName: '标签名称', tagSlug: '标签 slug', tagCount: '文章数（自动）',
    tagDeleteConfirm: '确定删除这个标签？已有文章里的标签不会自动移除。',
    // 外观
    siteSaved: '已写回 site.ts · SITE', headerLabel: '菜单文字', headerHref: '链接', headerHot: 'HOT 标记',
    headerAdd: '新增菜单项', headerSaved: '已写回 site.ts · NAV',
    footColumns: '页脚栏目', footLinks: '链接', footSocials: '社交按钮', footLinkCount: '{count} 条链接',
    footColumnTitle: '栏目名称', footAdd: '加一栏', footSocialAdd: '加社交按钮', footSaved: '已写回 site.ts · FOOTER_COLUMNS / SOCIALS',
    blockSaved: '已写回 promos.ts', blockAdd: '加一个区块', blockEmpty: '这个区块还没有内容',
    blocksScopeHint: '这里只放全站公共区块（侧栏推广、促销横幅等）；单页文案请到「页面」里改。',
    blockPageBadge: '区块页', blockPageHint: '直接编辑这个页面的 JSON 数据，保存即写主机仓库；前台需提交后重新构建。',
    // 页面
    newPage: '新建页面', pageTemplate: '模板', pageCrumb: '面包屑', pageLead: '导语',
    pagePath: '自定义路径', pageComponent: '组件', pageSaved: '已保存页面，前台 pnpm dev 即时生效',
    pageBodyPlaceholder: '页面正文 Markdown。源码 / 预览切换，不做所见即所得。',
    systemPages: '模板页', systemPagesHint: '模板页的版式写在 Astro 模板里，后台只改会变的文案；保存后要构建 / 发布才在线上生效。',
    tplPageBadge: '模板页', mdPageBadge: 'md',
    tplPagesHint: '带「模板页」标记的页面版式写在 Astro 模板里，只能改文案字段；保存后要构建 / 发布才在线上生效。',
    tplEditorHint: '版式在 Astro 模板里，这里只编辑会变的文案，保存写入 data/systemPages.json。',
    tplSaved: '已保存模板页文案',
    tplListAdd: '加一条', tplListEmpty: '还没有内容', tplSelectEmpty: '先加分组', tplDeleteRow: '删除这一条？',
    homePage: '首页', aboutPage: '青松简介', faqPage: '常见问题和留言',
    templatePage: '模板页面', componentPage: '组件页面',
    componentPageHint: '该页面正文由前台组件渲染，后台只编辑标题、描述等基础字段；内容数据请到对应面板管理。',
    viewFrontend: '查看前台', manageTools: '去工具面板',
    openFrontend: '打开前台页面', tplExpandAll: '全部展开', tplCollapseAll: '全部收起',
    // 评论
    statusAll: '全部', statusPending: '待审核', statusApproved: '已通过', statusSpam: '垃圾',
    approve: '通过', spam: '标垃圾', reply: '回复', replyPlaceholder: '以站长身份回复…',
    page: '页面', who: '访客', content: '内容', date: '时间', status: '状态', actions: '操作',
    noComments: '没有符合条件的评论',
    // D1 留言 / 点赞 / 点击（HouseScenery）
    message: '留言', statusNew: '未读', statusRead: '已读',
    markRead: '标已读', markUnread: '标未读', noMessages: '没有符合条件的留言',
    msgDeleteConfirm: '确定删除这条留言？',
    statsReadOnlyHint: '只读统计 · 数据直读 D1，不经 Worker', noStats: '还没有统计数据',
    // 内容类型（CPT 式）
    typeNew: '新建类型', typeSettings: '类型设置', typeBuiltin: '内置',
    typeName: '类型名称', typeNameEn: '英文名', typeSlug: '类型 slug',
    typeSlugHint: '小写字母 / 数字 / 短横线，创建后不能改',
    typeFields: '字段', typeAddField: '加一个字段', typeFieldKey: '字段 key',
    typeFieldLabel: '字段名称', typeFieldType: '字段类型', typeFieldDelete: '删字段',
    typeSaved: '已保存类型定义', typeDeleted: '已删除类型',
    typeDelete: '删除类型', typeDeleteConfirm: '删除类型「{name}」会同时删除它的 {count} 条记录，确定吗？',
    typeNoRecords: '这个类型还没有记录', typeRecordSaved: '已写回该类型的记录文件',
    typeDataFile: '记录文件', typeLoadFail: '读取类型定义失败：',
    typeList: '类型列表', typeRecords: '记录', typeNoTypes: '还没有自建类型，点「新建类型」开始',
    typeAddRow: '加一行', typeSaveRecords: '保存记录', typeRecordsHint: '字段由类型定义决定，保存写回该类型的记录文件',
    typeFieldEn: '英文名称', typeNewHint: '新建类型：填好名称和字段再保存', typeSelectHint: '选一个类型，或新建类型',
    fieldText: '单行文本', fieldTextarea: '长文本', fieldNumber: '数字', fieldCheckbox: '勾选', fieldDate: '日期', fieldUrl: '链接',
    // 联盟
    linkSlug: '标识', title: '标题', note: '备注', url: '链接', clicks: '点击',
    search: '搜索', import: '导入', importHint: '粘贴 JSON 或 CSV，合并导入',
    addLink: '新增链接', saveAll: '保存全部', unsaved: '有未保存的修改',
    // 联盟产品
    productSlug: 'slug', productName: '产品名', productBrand: '品牌', productCats: '分类',
    productPrice: '价格', productAffUrl: '联盟链接', productImage: '图片', productSummary: '简介',
    productCampaign: '计划', productFile: '来源文件', addProduct: '新增产品',
    productHint: '只编辑常用字段；图库、详情、规格等其他字段原样保留',
    affTermHint: '类目 / 标签词条与产品分配，保存后写回站点 taxonomy.json（与文章分类共用）。',
    affTermSearch: '筛选词条或产品', affTermAdd: '新增词条', affTermName: '名称', affTermOrder: '排序',
    affTermProducts: '分配产品', affTermEmpty: '还没有词条，点「新增词条」开始', affTermSaved: '词条已保存',
    productSaved: '已写回产品文件', emptyProductSlug: '产品 slug 不能为空',
    // 跳转
    from: '来源路径', to: '目标', code: '状态码', hits: '命中',
    addRedirect: '新增跳转',
    redirectFromBad: '来源路径必须以 / 开头', redirectToRequired: '目标不能为空',
    // 404
    path: '路径', count: '次数', last: '最近', clearOld: '清理 180 天前',
    // 登录
    password: '密码', login: '登录', loginHint: '输入用户名或邮箱与密码', loginId: '用户名或邮箱', loginError: '密码错误', logout: '退出',
    adminToken: '管理 Token（ADMIN_TOKEN）', loginTokenHint: '使用服务器 .env 里的 ADMIN_TOKEN 登录', enter: '进入',
    useToken: '使用管理 Token 登录', backToPassword: '返回用户名密码登录',
    createAdmin: '创建第一个管理员', bootstrapHint: 'Token 验证通过，设置用户名密码后即可日常登录',
    viewSite: '查看网站', collapseSidebar: '折叠侧栏', expandSidebar: '展开侧栏',
    // 提示与错误（原先散落在代码里的中文）
    siteOwner: '站长', replyMark: '↳ 回复',
    noFrontmatter: '缺少 frontmatter', imageDecodeFail: '图片解码失败',
    compressing: '正在压缩 {name}（{i}/{n}）…', compressFail: '压缩 {name} 失败：{msg}',
    uploadingImages: '正在上传 {n} 张图片…', uploadedImages: '已上传 {n} 张，已生效',
    uploadFail: '上传失败：{msg}',
    compressingCover: '正在压缩封面…', uploadingCover: '正在上传封面…',
    coverUploaded: '封面已上传，已生效', coverUploadFail: '封面上传失败：{msg}',
    slugRequired: 'slug 不能为空',
    publishConfirm: '确定发布 {slug}？CI 构建后约 2–4 分钟生效。',
    publishUnchanged: '内容与仓库一致，无需提交',
    published: '已提交：{url}，CI 构建后生效',
    idRequired: 'ID 不能为空：{name}', titleRequired: '标题不能为空：{id}', idDup: 'ID 已存在：{id}',
    toolSlugRequired: 'slug 不能为空：{name}', toolNameRequired: '名称不能为空：{slug}',
    deleteCommentConfirm: '确定删除这条评论？', emptyLinkSlug: '标识不能为空',
    dropConfirm: '条数从 {before} 骤降到 {after}，确定要删除这么多吗？',
    clearOldConfirm: '确定清理 180 天前的记录？',
    discardSwitch: '有未保存的修改，确定切换项目吗？', discardLeave: '有未保存的修改，确定离开吗？',
    // 作者管理
    authorHint: '文章作者从这里选；作者 slug 对应前台 /author/<slug>/ 归档地址。改昵称不会改已有文章里的作者名。',
    authorAtLeastOne: '至少要保留一位作者', authorInUse: '{name} 仍被 {count} 篇文章使用，删除后那些文章的作者名不会自动改',
    // 老后台四块增强功能
    sourceAll: '全部来源', sourceGuestbook: '留言页', sourceArticle: '文章评论',
    pageTotal: '共 {count} 条{note} · 第 {page}/{total} 页（{from}-{to}）', prevPage: '上一页', nextPage: '下一页', perPage: '每页', apiNotFound: '接口不存在，服务可能还是旧进程：重启 node server.mjs 后再试。',
    copyPath: '复制路径', copyUrl: '复制链接', exportJson: '导出 JSON', exportCsv: '导出 CSV', importFromFile: '从文件导入…',
    linkUrlBad: '目标链接要以 http:// 或 https:// 开头', linkSlugBad: 'Slug 只能用字母、数字、- 和 _',
    linkSlugDup: 'Slug 已存在：{slug}', linkHint: '对外地址 /goto/<slug>/；导入是合并，不删已有条目。',
    filteredNote: '（全部 {count} 条，已筛选）',
    toRedirect: '转为重定向', redirectPrompt: '把 {path} 重定向到（/path 或完整 URL）：',
    redirectHint: '保存即生效，不用重新部署；改来源路径会先删旧规则再写新规则。',
    clearOldCountConfirm: '将清除 {count} 条 180 天前无访问的记录，确定？', noOldRecords: '没有 180 天前的记录',
    // 媒体库
    media: '媒体库', mediaUpload: '上传图片', mediaSearch: '搜索文件名', mediaEmpty: '还没有图片，先上传一张',
    mediaDeleteConfirm: '确定删除这张图片？删除后无法恢复。', mediaRefs: '图片仍被以下内容引用，删前请先解除引用：',
    mediaForceDelete: '仍要强制删除', mediaDeleted: '图片已删除', mediaPick: '从媒体库选', mediaPickTitle: '选择图片', mediaUrl: '图片 URL',
    mediaNoConfig: '该项目没有配置 uploadDir，不能管理媒体库', mediaSelected: '已选择：{url}',
    mediaView: '排列方式', mediaGrid: '分栏', mediaList: '列表', view: '查看',
    mediaDetail: '图片详情', mediaTitle: '标题', mediaAlt: '替代文字 (alt)', mediaCaption: '说明 (caption)',
    mediaUsage: '引用位置', mediaNoUsage: '暂无引用',
    // 用户与修订
    users: '用户', userNew: '新建用户', userName: '用户名', userPassword: '密码（新建必填，编辑留空不改）',
    userRole: '角色', roleAdmin: '管理员', roleEditor: '编辑', userHint: '用户即作者：展示名用于文章署名与站点「管理」；admin 全权，editor 不能进站点信息 / 外观 / 工具 / 联盟 / 内容类型 / 跳转规则，也不能删媒体。',
    displayName: '展示名（作者署名）', bio: '简介', userEmail: '邮箱', userEmailHint: '选填，用于联系与通知，不参与登录',
    userDenied: '当前角色没有权限', history: '历史', historyEmpty: '还没有历史版本', historyRestore: '恢复此版本',
    historyRestoreConfirm: '确定恢复这个版本？恢复前会先保存当前版本。', historyDiff: '行级对比', historyLoadFail: '读取历史失败：',
    auditSaved: '已写入操作日志',
  },
  en: {
    brand: 'Intence', project: 'Project', currentProject: 'Qingsong B2C',
    overview: 'Overview', siteInfo: 'Site info', recentArticles: 'Recent articles', quickEntry: 'Quick access',
    articles: 'Articles', pages: 'Pages', media: 'Media', taxonomy: 'Taxonomy', users: 'Users',
    ovArticlesSub: '{n} published', ovScheduledSub: 'Waiting for scheduled publish', ovPagesSub: 'Static pages',
    ovMediaSub: 'Images in upload dir', ovNoArticles: 'No articles yet — create one from Articles.',
    connected: 'Connected', notConnected: 'Not connected',
    visits: 'Visitor stats', visitors: 'Visitors', views: 'Pageviews', visitDays: 'Last 30 days',
    visitSources: 'Source types', visitReferrers: 'Referring sites', visitPages: 'Page views', visitDirect: 'Direct',
    visitPeriod: 'Period', visitPeriodToday: 'Today', visitPeriodYesterday: 'Yesterday', visitPeriod7: 'Last 7 days', visitPeriod14: 'Last 14 days', visitPeriodMonth: 'This month',
    visitDetailPartial: 'Per-day details start from this update; older views only have totals.',
    visitAdminIps: 'Excluded IPs', visitAdminIpsHint: 'IPs used to sign in are excluded automatically; add a CIDR range (e.g. 43.172.0.0/16) to block cloud crawlers. Real visitors behind the same NAT are excluded too — remove a rule if that is wrong.',
    visitAdminIpsAdd: 'Add IP / range', visitAdminIpsEmpty: 'No exclusion rules yet.', visitAdminIpsRemove: 'Remove',
    visitSourcesTitle: 'Sources', visitClear: 'Clear visit stats', visitClearShort: 'Clear',
    visitClearConfirm: 'Clear all visitor stats of this project (visitors, pageviews, referring sites, page views)? The excluded IP list is kept. This cannot be undone.',
    visitClearDone: 'Cleared: {visitors} visitors · {views} pageviews',
    visitClearHint: 'Counting restarts from zero; only this project is affected and the excluded IP list is kept.',
    updateCheck: 'Check for updates', updateAvailable: 'Update available', updateUpToDate: 'You are up to date',
    updateCurrent: 'Current', updateLatest: 'Latest', updatePublished: 'Published', updateNotes: 'Release notes',
    updateView: 'View update', updateForce: 'Re-check', updateChecking: 'Checking…', updateFail: 'Check failed',
    updateOpenRelease: 'Open release page', updateCmd: 'Manual upgrade command',
    updateEntry: 'Admin entry path', updateEntryHint: 'To change it, update BASE_PATH in the install .env and the reverse-proxy rule, then restart. It cannot be changed here because the proxy would not follow.',
    updateCmdHint: 'Run as root on the host; only backend code is replaced — data/ is never touched.',
    updateAuto: 'Automatic updates (off by default)',
    updateAutoHint: 'When enabled, a host cron job checks and upgrades; install scripts/self-update.sh and its cron entry first. Settings live in the install dir and survive upgrades.',
    updateAutoSaved: 'Automatic update setting saved',
    updateApply: 'Upgrade now', updateApplying: 'Upgrading…', updateApplyConfirm: 'Upgrade to v{version}? The admin restarts for a few seconds — save any edits first.',
    updateApplyHint: 'Runs through the host root channel: data backed up first, health-checked, auto-rollback on failure.',
    updateChannelMissing: 'The one-click channel is not installed on the host; use the command below.',
    updateRestarting: 'Admin is restarting, waiting for the new version…', updateApplyDone: 'Upgraded to v{version}',
    updateApplyFailed: 'Upgrade failed: {error}', updateRolledBack: 'Rolled back to v{version}', updateRefresh: 'Reload page',
    updateFromTo: 'v{from} → v{to}', updateWaiting: 'Request queued, waiting for the host…', updateUpgradeTitle: 'Upgrade',
    visitSearch: 'Search engines', visitSocial: 'Social media', visitOther: 'Other sites',
    visitNoData: 'No visits yet — data is recorded when a front-end page loads.',
    visitsHint: 'Collected from front-end pageviews only (the admin panel is excluded). Visitors are deduplicated by a browser-local id, so numbers are approximate.',
    codes: 'Code & stats', codeStats: 'Tracking scripts', codeHead: 'Head code', codeBody: 'Body scripts',
    codeStatsHint: 'Paste full tracking scripts (GA / GTM / Baidu etc.). Output as-is in head; publish to make it live.',
    codeHeadHint: 'Output as-is in head — meta / link / script tags. Publish to make it live.',
    codeBodyHint: 'Output as-is at the end of body — scripts that belong at page bottom. Publish to make it live.',
    codeSaved: 'Code saved — publish to make it live',
    selectItem: 'Pick an item', selectHint: 'Connected data types can be edited here and saved back to the data file.',
    loading: 'Loading…', save: 'Save', saved: 'Saved', saving: 'Saving…',
    add: 'Add', delete: 'Delete', edit: 'Edit', cancel: 'Cancel', confirm: 'Confirm',
    target: 'Source', fields: 'Fields', slugTip: 'Internal id, used for routing and direct links',
    newArticle: 'New article', refresh: 'Refresh', filterTitleSlug: 'Filter by title or slug',
    saveLocal: 'Save', saveDraft: 'Save draft', draftSaved: 'Draft saved', scheduledSaved: 'Scheduled — publishes automatically when due',
    schedulePublish: 'Schedule publish', scheduleOn: 'Scheduled: publishes at pubDate (requires host cron calling publish-due)', scheduleOff: 'Not scheduled: Publish takes effect immediately',
    publish: 'Publish', update: 'Update', savedLocal: 'Saved locally (live on front-end)',
    publishSite: 'Publish to site', publishSiteHint: 'Commit saved content to GitHub; live about 2–4 min after CI',
    publishSiteConfirm: 'Commit the current backend content to GitHub and trigger a site build?',
    publishingSite: 'Publishing…', publishNoChanges: 'Nothing to publish — the site is already up to date.',
    publishedSite: 'Committed {n} files: {sha}. Live about 2–4 min after CI.',
    backList: 'Back to list', source: 'Source', preview: 'Preview',
    articleTitle: 'Title', articleSlug: 'Slug (URL)', slugHint: 'Generate from title',
    description: 'Summary (auto from body if empty)', image: 'Cover image path (optional)',
    body: 'Body Markdown (no frontmatter)', pubDate: 'Publish date (UTC+8)', updatedDate: 'Updated date (optional)',
    category: 'Main category', categories: 'Extra categories', tags: 'Tags (comma separated)',
    selectCategory: 'Select a category…', searchCategory: 'Type to filter categories…', noCategoryMatch: 'No match',
    selectedCategories: 'Selected extra categories', removeCategory: 'Remove',
    keywords: 'Keywords (comma separated)', author: 'Author', seoTitle: 'SEO title (optional)',
    canonical: 'Custom canonical (optional)', canonicalHint: 'Full URL; leave blank to use the default article URL', noindex: 'noindex (emits noindex,follow)',
    sidebar: 'Show sidebar', draftFlag: 'Save as draft (no front-end page)',
    status: 'Status', statePublished: 'Published', stateDraft: 'Draft', stateLocal: 'Local', stateScheduled: 'Scheduled',
    hasDraft: 'Has draft', noArticles: 'No articles', genSlug: 'Generate from title',
    modeLocalHint: 'Local mode: save writes the md file directly, front-end updates instantly.',
    modeGithubHint: 'Online mode: save draft then publish to GitHub, live in ~2-4 min.',
    modeLocalShort: 'Local · instant', modeGithubShort: 'GitHub · commit to publish', modeD1Short: 'D1 data source',
    importMd: 'Import MD', uploadCover: 'Upload…', insertImage: 'Insert image',
    bodyPlaceholder: 'Body Markdown. Paste a screenshot (Ctrl+V) or drop image files to compress & upload; paste a full md with frontmatter to split into fields',
    importMdFail: 'Failed to parse md: ', importMdConfirm: 'Unsaved changes will be overwritten by the import. Continue?',
    dealId: 'ID', dealCampaign: 'Campaign', dealCoupon: 'Coupon', dealStart: 'Start date', dealEnd: 'End date',
    dealImage: 'Image', dealDateHint: 'Date format 2026-11-23; empty end date = never expires',
    importFile: 'Import file', imported: 'Import', dealImportHint: 'Paste CSV or JSON (id / title / link required); merges by ID. Writes generated JSON — update the source CSV too',
    prodImportHint: 'Paste CSV (with slug column) or JSON array; merges by slug, existing products are kept',
    dealsReadOnlyHint: 'Read-only: deals are generated from CSV; edit the source instead',
    csvEmpty: 'CSV is empty',
    toolName: 'Name', toolTagline: 'Tagline', toolPrice: 'From price', toolFree: 'Free tier',
    toolCats: 'Categories', toolIcon: 'Icon', toolHref: 'Main link', toolHrefType: 'Link type', toolAffiliate: 'Affiliate slug',
    toolCatsHint: 'Separate categories with commas', toolSaved: 'Written back to tools.ts, front-end updates instantly',
    toolAffiliateHint: 'Affiliate slug: when shown in the homepage featured section, clicks go to /goto/<slug>/ first; empty means the main link above.',
    toolLinks: 'Links', toolOfficial: 'Official link', toolAffiliateUrl: 'Affiliate link', toolReviewUrl: 'Review page',
    toolActive: 'Active link on site', toolLinkHint: 'The three links are stored independently; the tool card on the front-end only uses the one selected as the active link.',
    toolLinkEmpty: 'The {type} is empty, so it cannot be active', toolLinkUrlBad: 'Invalid link: {url}',
    toolOfficialShort: 'Official', toolAffiliateShort: 'Affiliate', toolReviewShort: 'Review',
    toolReviewHint: 'Path of the on-site review article, e.g. /wordpress-com-review/',
    toolAffiliateUrlHint: 'A full affiliate URL or a /goto/<slug>/ short link.', toolAffiliatePh: 'https://… or /goto/<slug>/',
    toolActiveHint: 'Saving writes the selected link to the card href; the front-end only follows that one.',
    dealTime: 'Valid', dealDetail: 'Deal details', dealNew: 'New deal', dealContentHint: 'A | in the description means a line break (CSV convention)',
    catAddForm: 'Add new category', catEditForm: 'Edit category', catCancelEdit: 'Cancel editing',
    catAdvanced: 'Advanced: legacy path / aliases (optional)', catArticles: 'Posts', catChildShort: '+ Child',
    tagAddForm: 'Add new tag', tagEditForm: 'Edit tag',
    productDetail: 'Product details', productMain: 'Basic info', productContent: 'Content', productMedia: 'Links & images',
    productPlatform: 'Platform', productShort: 'Summary', productDescription: 'Description', productOfficialUrl: 'Official URL',
    productKeepHint: 'Detail blocks, gallery, specs, regular price and other fields are preserved and not edited here.',
    productMore: 'More fields', productJsonBad: 'Invalid JSON for {key}', productAllFields: 'Every field is editable here; saving writes back to the product file.',
    linkCopy: 'Copy', copyDone: 'Copied',
    // Taxonomy (category tree + tags)
    catTree: 'Categories', catTags: 'Tags', catName: 'Category name', catSlug: 'slug', catDesc: 'Description',
    catLegacy: 'Legacy path (301)', catAliases: 'Previous keys', catLegacyAliases: 'Legacy aliases',
    catParent: 'Parent', catTopLevel: '(top level)',
    catPath: 'Path', catAdd: 'Add category', catAddChild: 'Add child', catMoveUp: 'Move up', catMoveDown: 'Move down',
    catDeleteConfirm: 'Delete this category and all its children? Articles referencing it must be updated first.',
    catSaved: 'Written back to categories.ts; the picker is in sync',
    tagAdd: 'Add tag', tagName: 'Tag name', tagSlug: 'Tag slug', tagCount: 'Posts (auto)',
    tagDeleteConfirm: 'Delete this tag? Existing article tags will not be removed.',
    // Appearance
    siteSaved: 'Written back to site.ts · SITE', headerLabel: 'Label', headerHref: 'Link', headerHot: 'HOT badge',
    headerAdd: 'Add menu item', headerSaved: 'Written back to site.ts · NAV',
    footColumns: 'Footer columns', footLinks: 'Links', footSocials: 'Social buttons', footLinkCount: '{count} link(s)',
    footColumnTitle: 'Column title', footAdd: 'Add column', footSocialAdd: 'Add social button', footSaved: 'Written back to site.ts · FOOTER_COLUMNS / SOCIALS',
    blockSaved: 'Written back to promos.ts', blockAdd: 'Add block', blockEmpty: 'This block is empty',
    blocksScopeHint: 'Only site-wide blocks live here (sidebar promo, deals banner…). Per-page copy belongs in Pages.',
    blockPageBadge: 'Block page', blockPageHint: 'Edit this page data as JSON; saving writes the host repo. Rebuild the front-end to publish.',
    // Pages
    newPage: 'New page', pageTemplate: 'Template', pageCrumb: 'Breadcrumb', pageLead: 'Lead',
    pagePath: 'Custom path', pageComponent: 'Component', pageSaved: 'Page saved; front-end updates instantly',
    pageBodyPlaceholder: 'Page body Markdown. Switch between source / preview; no WYSIWYG.',
    systemPages: 'Template pages', systemPagesHint: 'Template pages are laid out in Astro templates; only the copy is editable here, and it goes live after a build / publish.',
    tplPageBadge: 'Template', mdPageBadge: 'md',
    tplPagesHint: 'Pages marked "Template" are laid out in Astro templates; only copy fields are editable, and changes go live after a build / publish.',
    tplEditorHint: 'Layout lives in the Astro template; edit only the copy here. Saving writes data/systemPages.json.',
    tplSaved: 'Template page copy saved',
    tplListAdd: 'Add row', tplListEmpty: 'Nothing here yet', tplSelectEmpty: 'Add a group first', tplDeleteRow: 'Delete this row?',
    homePage: 'Home', aboutPage: 'About', faqPage: 'FAQ & messages',
    templatePage: 'Template page', componentPage: 'Component page',
    componentPageHint: 'This page body is rendered by a front-end component. Only basic fields are editable here; manage the data in the matching panel.',
    viewFrontend: 'View live page', manageTools: 'Open Tools',
    openFrontend: 'Open live page', tplExpandAll: 'Expand all', tplCollapseAll: 'Collapse all',
    statusAll: 'All', statusPending: 'Pending', statusApproved: 'Approved', statusSpam: 'Spam',
    approve: 'Approve', spam: 'Spam', reply: 'Reply', replyPlaceholder: 'Reply as site owner…',
    page: 'Page', who: 'Visitor', content: 'Content', date: 'Date', status: 'Status', actions: 'Actions',
    noComments: 'No comments match this filter',
    // D1 messages / likes / clicks (HouseScenery)
    message: 'Message', statusNew: 'New', statusRead: 'Read',
    markRead: 'Mark read', markUnread: 'Mark unread', noMessages: 'No messages match this filter',
    msgDeleteConfirm: 'Delete this message?',
    statsReadOnlyHint: 'Read-only stats · fetched directly from D1, not via Worker', noStats: 'No stats yet',
    typeNew: 'New type', typeSettings: 'Type settings', typeBuiltin: 'Built-in',
    typeName: 'Type name', typeNameEn: 'English name', typeSlug: 'Type slug',
    typeSlugHint: 'Lowercase letters / digits / hyphens; cannot change after creation',
    typeFields: 'Fields', typeAddField: 'Add field', typeFieldKey: 'Field key',
    typeFieldLabel: 'Field label', typeFieldType: 'Field type', typeFieldDelete: 'Remove',
    typeSaved: 'Type definition saved', typeDeleted: 'Type deleted',
    typeDelete: 'Delete type', typeDeleteConfirm: 'Deleting "{name}" also deletes its {count} record(s). Continue?',
    typeNoRecords: 'This type has no records yet', typeRecordSaved: 'Written back to this type\'s record file',
    typeDataFile: 'Record file', typeLoadFail: 'Failed to load type definitions: ',
    typeList: 'Types', typeRecords: 'Records', typeNoTypes: 'No custom types yet. Click "New type" to start.',
    typeAddRow: 'Add row', typeSaveRecords: 'Save records', typeRecordsHint: 'Fields come from the type definition; saving writes back to this type\'s record file',
    typeFieldEn: 'English label', typeNewHint: 'New type: fill in the name and fields, then save', typeSelectHint: 'Pick a type, or create a new one',
    fieldText: 'Text', fieldTextarea: 'Long text', fieldNumber: 'Number', fieldCheckbox: 'Checkbox', fieldDate: 'Date', fieldUrl: 'URL',
    linkSlug: 'Slug', title: 'Title', note: 'Note', url: 'URL', clicks: 'Clicks',
    search: 'Search', import: 'Import', importHint: 'Paste JSON or CSV to merge',
    addLink: 'New link', saveAll: 'Save all', unsaved: 'Unsaved changes',
    productSlug: 'Slug', productName: 'Name', productBrand: 'Brand', productCats: 'Categories',
    productPrice: 'Price', productAffUrl: 'Affiliate URL', productImage: 'Image', productSummary: 'Summary',
    productCampaign: 'Campaign', productFile: 'Source file', addProduct: 'New product',
    productHint: 'Only common fields are editable; galleries, details, specs and other fields stay as they are',
    affTermHint: 'Category / tag terms and product assignments; saved back to taxonomy.json (shared with article terms).',
    affTermSearch: 'Filter terms or products', affTermAdd: 'Add term', affTermName: 'Name', affTermOrder: 'Order',
    affTermProducts: 'Assigned products', affTermEmpty: 'No terms yet; click Add term to start', affTermSaved: 'Terms saved',
    productSaved: 'Written back to product files', emptyProductSlug: 'Product slug is required',
    from: 'From path', to: 'To', code: 'Code', hits: 'Hits',
    addRedirect: 'Add redirect',
    redirectFromBad: 'From path must start with /', redirectToRequired: 'To is required',
    path: 'Path', count: 'Count', last: 'Last', clearOld: 'Clear older than 180 days',
    password: 'Password', login: 'Log in', loginHint: 'Enter username or email and password', loginId: 'Username or email', loginError: 'Wrong password', logout: 'Log out',
    adminToken: 'Admin token (ADMIN_TOKEN)', loginTokenHint: 'Use the ADMIN_TOKEN from the server .env', enter: 'Enter',
    useToken: 'Sign in with admin token', backToPassword: 'Back to username and password',
    createAdmin: 'Create the first admin', bootstrapHint: 'Token verified. Set a username and password for daily sign-in.',
    viewSite: 'View site', collapseSidebar: 'Collapse sidebar', expandSidebar: 'Expand sidebar',
    siteOwner: 'Owner', replyMark: '↳ Reply',
    noFrontmatter: 'Missing frontmatter', imageDecodeFail: 'Failed to decode image',
    compressing: 'Compressing {name} ({i}/{n})…', compressFail: 'Failed to compress {name}: {msg}',
    uploadingImages: 'Uploading {n} image(s)…', uploadedImages: 'Uploaded {n} image(s)',
    uploadFail: 'Upload failed: {msg}',
    compressingCover: 'Compressing cover…', uploadingCover: 'Uploading cover…',
    coverUploaded: 'Cover uploaded', coverUploadFail: 'Cover upload failed: {msg}',
    slugRequired: 'Slug is required',
    publishConfirm: 'Publish {slug}? It goes live in ~2–4 min after the CI build.',
    publishUnchanged: 'Content matches the repository — nothing to commit',
    published: 'Committed: {url}; live after the CI build',
    idRequired: 'ID is required: {name}', titleRequired: 'Title is required: {id}', idDup: 'ID already exists: {id}',
    toolSlugRequired: 'Slug is required: {name}', toolNameRequired: 'Name is required: {slug}',
    deleteCommentConfirm: 'Delete this comment?', emptyLinkSlug: 'Slug is required',
    dropConfirm: 'Count dropped from {before} to {after}. Delete that many anyway?',
    clearOldConfirm: 'Clear records older than 180 days?',
    discardSwitch: 'Discard unsaved changes and switch project?', discardLeave: 'Discard unsaved changes and leave?',
    // Authors
    authorHint: 'Pick the article author from this list; the slug maps to /author/<slug>/ on the site. Renaming does not rewrite existing articles.',
    authorAtLeastOne: 'Keep at least one author', authorInUse: '{name} is still used by {count} articles; deleting it will not rewrite those articles',
    // Old backend parity: comments / links / 404 / redirects
    sourceAll: 'All sources', sourceGuestbook: 'Guestbook', sourceArticle: 'Article comments',
    pageTotal: '{count} total{note} · page {page}/{total} ({from}-{to})', prevPage: 'Previous', nextPage: 'Next', perPage: 'Per page', apiNotFound: 'Endpoint not found. The server may still be an old process — restart node server.mjs.',
    copyPath: 'Copy path', copyUrl: 'Copy URL', exportJson: 'Export JSON', exportCsv: 'Export CSV', importFromFile: 'Import file…',
    linkUrlBad: 'Target link must start with http:// or https://', linkSlugBad: 'Slug may only contain letters, digits, - and _',
    linkSlugDup: 'Slug already exists: {slug}', linkHint: 'Public path: /goto/<slug>/; imports merge without deleting existing rows.',
    filteredNote: ' ({count} total, filtered)',
    toRedirect: 'Make redirect', redirectPrompt: 'Redirect {path} to (/path or full URL):',
    redirectHint: 'Changes take effect immediately, no redeploy needed; changing the from path removes the old rule first.',
    clearOldCountConfirm: 'Clear {count} records with no visits in the last 180 days?', noOldRecords: 'No records older than 180 days',
    // Media library
    media: 'Media', mediaUpload: 'Upload images', mediaSearch: 'Search file name', mediaEmpty: 'No images yet — upload one first',
    mediaDeleteConfirm: 'Delete this image? This cannot be undone.', mediaRefs: 'This image is still referenced by:',
    mediaForceDelete: 'Delete anyway', mediaDeleted: 'Image deleted', mediaPick: 'Pick from media', mediaPickTitle: 'Choose an image', mediaUrl: 'Image URL',
    mediaNoConfig: 'This project has no uploadDir configured', mediaSelected: 'Selected: {url}',
    mediaView: 'View', mediaGrid: 'Grid', mediaList: 'List', view: 'View',
    mediaDetail: 'Image details', mediaTitle: 'Title', mediaAlt: 'Alt text', mediaCaption: 'Caption',
    mediaUsage: 'Used in', mediaNoUsage: 'Not referenced',
    // Users & revisions
    users: 'Users', userNew: 'New user', userName: 'Username', userPassword: 'Password (required on create, blank to keep)',
    displayName: 'Display name (byline)', bio: 'Bio', userEmail: 'Email', userEmailHint: 'Optional; for contact and notifications, not used to sign in',
    userRole: 'Role', roleAdmin: 'Admin', roleEditor: 'Editor',
    userHint: 'A user is an author: the display name is the byline and the site "manager". Admin has full access; editors cannot open site info / appearance / tools / affiliate / content types / redirects, and cannot delete media.',
    userDenied: 'Your role has no access to this page', history: 'History', historyEmpty: 'No revisions yet', historyRestore: 'Restore this version',
    historyRestoreConfirm: 'Restore this version? The current version will be saved first.', historyDiff: 'Line diff', historyLoadFail: 'Failed to load history: ',
    auditSaved: 'Written to the audit log',
  },
};

let lang = localStorage.getItem('intence-lang') === 'en' ? 'en' : 'zh';
let manifest = { items: [] };
let session = { authRequired: false, authMode: 'none', authenticated: true, projects: [], defaultProject: '', user: null, siteName: '', siteTagline: '', siteLogo: '' };
let authMode = 'none';
let currentProject = localStorage.getItem('intence-project') || '';
let currentProjectInfo = null;
let activeSlug = null;
let dirty = false;

const elNav = document.getElementById('nav');
const elPanel = document.getElementById('panel');
const elPill = document.getElementById('conn-pill');
const elLogout = document.getElementById('logout-btn');
const elOverlay = document.getElementById('login-overlay');
const elProjectSelect = document.getElementById('project-select');
const elProjectName = document.getElementById('project-name');
const elProjectPath = document.getElementById('project-path');
const elSidebarToggle = document.getElementById('sidebar-toggle');
const elSidebarReopen = document.getElementById('sidebar-reopen');
const elViewSite = document.getElementById('view-site');
const elSidebarVersion = document.getElementById('sidebar-version');
const elBrandFavicon = document.getElementById('brand-favicon');
const elBrandMark = document.getElementById('brand-mark');
const elTabFavicon = document.getElementById('tab-favicon');
const SIDEBAR_KEY = 'intence-sidebar-collapsed';
let updateInfo = null;

/** 外观 → 样式的 8 个语义色 + 字体，实时作用到后台界面 */
function applyThemeVars(theme, root = document.documentElement) {
  const c = theme?.colors || {};
  const set = (key, value) => {
    if (value) root.style.setProperty(key, value);
    else root.style.removeProperty(key);
  };
  set('--accent', c.primary);
  set('--accent-soft', c.primary ? `color-mix(in oklab, ${c.primary} 14%, white)` : '');
  set('--accent-border', c.primary ? `color-mix(in oklab, ${c.primary} 45%, white)` : '');
  set('--bg', c.background);
  set('--surface', c.background ? `color-mix(in oklab, ${c.background} 94%, white)` : '');
  set('--text', c.text);
  set('--muted', c.textSecondary);
  set('--muted-2', c.textSecondary ? `color-mix(in oklab, ${c.textSecondary} 70%, white)` : '');
  set('--heading', c.heading);
  set('--link', c.link);
  set('--on-accent', c.onPrimary);
  set('--border', c.border);
  set('--border-soft', c.border ? `color-mix(in oklab, ${c.border} 55%, white)` : '');
  set('--admin-font', theme?.fontBody || '');
  set('--admin-heading-font', theme?.fontHeading || theme?.fontBody || '');
}

/** 通用品牌：项目 brand 块驱动配色与顶栏图标；没配就退回 style.css 默认值 */
const BRAND_CSS_VARS = [['accent', '--accent'], ['accentSoft', '--accent-soft'], ['accentBorder', '--accent-border']];
function applyBrand(brand) {
  const root = document.documentElement;
  // 站点外观里的主题色 / 字体也作用于后台；项目没配时退回项目 brand，再退回默认样式
  const theme = currentProjectInfo?.theme || brand?.theme || null;
  applyThemeVars(theme, root);
  const themeColor = String(theme?.colors?.primary || currentProjectInfo?.themeColor || brand?.themeColor || '').trim();
  const themeFont = String(theme?.fontBody || currentProjectInfo?.themeFont || brand?.themeFont || '').trim();
  const colors = {
    accent: themeColor || brand?.accent || '',
    accentSoft: themeColor ? `color-mix(in oklab, ${themeColor} 14%, white)` : (brand?.accentSoft || ''),
    accentBorder: themeColor ? `color-mix(in oklab, ${themeColor} 45%, white)` : (brand?.accentBorder || ''),
  };
  for (const [key, cssVar] of BRAND_CSS_VARS) {
    if (colors[key]) root.style.setProperty(cssVar, colors[key]);
    else if (!theme?.colors?.primary) root.style.removeProperty(cssVar);
  }
  if (themeFont && !theme?.fontBody) root.style.setProperty('--admin-font', themeFont);
  // 服务端为登录页注入的默认品牌样式：当前项目没配品牌/主题时撤掉，避免串色
  if (!brand && !theme && !themeColor && !themeFont) document.getElementById('intence-brand-vars')?.remove();
  applyBrandFavicon(brand);
}

/** 标签页图标跟随当前项目 favicon；取不到或加载失败时留空图标，不显示浏览器默认地球 */
function applyTabFavicon(src) {
  if (!elTabFavicon) return;
  elTabFavicon.onerror = null;
  elTabFavicon.href = src || 'data:,';
  if (src) elTabFavicon.onerror = () => {
    elTabFavicon.onerror = null;
    elTabFavicon.href = 'data:,';
  };
}

/** 顶栏品牌图标优先取项目 brand.favicon，其次兼容站点 site.favicon；加载失败退回抽象标记 */
function applyBrandFavicon(brand) {
  const raw = brand?.favicon || currentProjectInfo?.siteFavicon || '';
  const base = brand?.siteUrl || currentProjectInfo?.siteUrl || location.origin;
  let src = '';
  try { if (raw) src = new URL(raw, base).href; } catch { src = ''; }
  applyTabFavicon(src);
  if (!elBrandFavicon || !elBrandMark) return;
  if (!src) { elBrandFavicon.hidden = true; elBrandMark.hidden = false; return; }
  elBrandFavicon.onload = () => { elBrandMark.hidden = true; elBrandFavicon.hidden = false; };
  elBrandFavicon.onerror = () => { elBrandMark.hidden = false; elBrandFavicon.hidden = true; };
  elBrandFavicon.src = src;
}

function applySidebarState() {
  const collapsed = localStorage.getItem(SIDEBAR_KEY) === '1';
  document.body.classList.toggle('sidebar-collapsed', collapsed);
  elSidebarReopen.hidden = !collapsed;
  elSidebarToggle.title = t(collapsed ? 'expandSidebar' : 'collapseSidebar');
}

function t(key, vars) {
  let text = I18N[lang][key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, String(v));
  return text;
}
/** 后台列表里的标题跳转到前台对应页面 */
function adminFrontHref(path) {
  const base = currentProjectInfo?.siteUrl || location.origin;
  try { return new URL(path || '/', base).href; } catch { return path || '/'; }
}

function pick(obj, enKey, zhKey) { return lang === 'en' ? (obj[enKey] || obj[zhKey]) : obj[zhKey]; }
function kindLabel(kind) {
  const map = lang === 'en'
    ? { json: 'JSON', md: 'MD', 'json-list': 'List', 'json-tree': 'Tree', media: 'MEDIA' }
    : { json: 'JSON', md: 'MD', 'json-list': '列表', 'json-tree': '树', media: '媒体' };
  return map[kind] || String(kind).toUpperCase();
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
// 单层 <p>…</p> 包裹：编辑时剥壳显示，保存时补回（前台按 HTML 渲染）
const P_WRAP_RE = /^\s*<p(?:\s[^>]*)?>\s*([\s\S]*?)\s*<\/p>\s*$/i;

// ---------------- 老后台四块通用工具：分页 / slug / 头像 / 复制 / 下载 ----------------

const GUESTBOOK_SLUG = 'faq-leave-message';
const PAGE_SIZES = [30, 50, 100];
const pageSizeState = {};   // key -> 每页条数，默认 30
const pageState = {};       // key -> 当前页
function pageSizeOf(key) { return pageSizeState[key] || 30; }
function paginate(key, items) {
  const size = pageSizeOf(key);
  const total = Math.max(1, Math.ceil(items.length / size));
  pageState[key] = Math.min(Math.max(1, pageState[key] || 1), total);
  const page = pageState[key];
  return {
    slice: items.slice((page - 1) * size, page * size), page, total, count: items.length, size,
    from: items.length ? (page - 1) * size + 1 : 0, to: Math.min(page * size, items.length),
  };
}
function pagerHtml(key, info, note = '') {
  if (!info.count) return '';
  const nums = [];
  for (let i = 1; i <= info.total; i++) {
    const far = info.total > 7 && Math.abs(i - info.page) > 1 && i !== 1 && i !== info.total;
    if (far) { if (nums[nums.length - 1] !== '…') nums.push('…'); continue; }
    nums.push(i);
  }
  return `<div class="pager">
    <span class="pager-info">${esc(t('pageTotal', { count: info.count, note, page: info.page, total: info.total, from: info.from, to: info.to }))}</span>
    ${info.total > 1 ? `<button class="btn-mini" data-pager="${key}" data-page="${info.page - 1}" ${info.page <= 1 ? 'disabled' : ''}>${t('prevPage')}</button>
    ${nums.map((n) => n === '…' ? '<span class="pager-gap">…</span>'
      : `<button class="btn-mini ${n === info.page ? 'primary' : ''}" data-pager="${key}" data-page="${n}">${n}</button>`).join('')}
    <button class="btn-mini" data-pager="${key}" data-page="${info.page + 1}" ${info.page >= info.total ? 'disabled' : ''}>${t('nextPage')}</button>` : ''}
    <label class="pager-size">${t('perPage')}
      <select data-pager-size="${key}">${PAGE_SIZES.map((n) => `<option value="${n}" ${n === info.size ? 'selected' : ''}>${n}</option>`).join('')}</select>
    </label>
  </div>`;
}
function bindPager(box, key, redraw) {
  box.querySelectorAll(`[data-pager="${key}"]`).forEach((b) => b.addEventListener('click', () => {
    pageState[key] = Number(b.dataset.page);
    redraw();
  }));
  const sizeSel = box.querySelector(`[data-pager-size="${key}"]`);
  if (sizeSel) sizeSel.addEventListener('change', () => {
    pageSizeState[key] = Number(sizeSel.value) || 30;
    pageState[key] = 1;
    redraw();
  });
}
function slugify(s) {
  const base = String(s || '').toLowerCase().replace(/['’"]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
  return base || 'link-' + Date.now().toString(36).slice(-6);
}
function avatarHtml(name) {
  const n = String(name || t('siteOwner')).trim() || t('siteOwner');
  let h = 0;
  for (let i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
  const colors = ['#5b8def', '#e07a5f', '#3d9a76', '#9b6fc4', '#d9803c', '#2f9e9e', '#c2567a'];
  return `<span class="cm-avatar" style="background:${colors[h % colors.length]}">${esc([...n][0] || '匿')}</span>`;
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); setSaveState(t('saved'), 'ok'); }
  catch (e) { setSaveState(e.message, 'err'); }
}
function downloadText(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function refreshPendingCount() {
  const btn = document.querySelector('.nav-item[data-slug="content-comments"]');
  if (!btn) return;
  btn.querySelector('.nav-badge')?.remove();
  try {
    const d = await api('/api/admin/comments?status=pending');
    const n = (d.comments || []).length;
    if (n) {
      const badge = document.createElement('span');
      badge.className = 'nav-badge';
      badge.textContent = String(n);
      btn.appendChild(badge);
    }
  } catch { /* 没有评论数据源时静默 */ }
}

function applyStaticI18n() {
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  elPill.textContent = t('connected');
  // 「退出」文案由 [data-i18n] 统一处理，这里不能再 textContent 覆盖（会清掉内层 span）
  document.querySelectorAll('.lang-btn').forEach((b) => b.classList.toggle('active', b.dataset.lang === lang));
  // 登录页文案/输入框随鉴权方式切换，品牌取服务端配置（各站 .env 各配一份）
  applyLoginChrome();
  if (currentProjectInfo) {
    elProjectName.textContent = lang === 'en' ? (currentProjectInfo.nameEn || currentProjectInfo.name) : currentProjectInfo.name;
    const modeKey = currentProjectInfo.publishMode === 'local' ? 'modeLocalShort'
      : currentProjectInfo.publishMode === 'github' ? 'modeGithubShort'
      : currentProjectInfo.source === 'd1' ? 'modeD1Short' : 'modeLocalShort';
    elProjectPath.textContent = currentProjectInfo.id + ' · ' + t(modeKey);
  }
  applyBrand(currentProjectInfo?.brand || session.brand || null);
  renderVersionBadge();
  applySidebarState();
}

// ---------------- 项目切换 ----------------

function renderProjectSelect() {
  const projects = session.projects || [];
  if (!projects.length) return;
  if (!projects.some((p) => p.id === currentProject)) currentProject = session.defaultProject || projects[0].id;
  elProjectSelect.innerHTML = projects.map((p) =>
    `<option value="${esc(p.id)}" ${p.id === currentProject ? 'selected' : ''}>${esc(lang === 'en' ? (p.nameEn || p.name) : p.name)}</option>`
  ).join('');
}
async function switchProject(id) {
  if (dirty && !confirm(t('discardSwitch'))) {
    elProjectSelect.value = currentProject;
    return;
  }
  currentProject = id;
  localStorage.setItem('intence-project', id);
  dirty = false;
  activeSlug = null;
  await bootData();
}

// ---------------- 登录 ----------------

// 所有请求都用相对路径：页面挂在 /managercenter/ 下时自动带前缀，本地根路径下不变。
// token 模式沿用老后台习惯：只存本机浏览器，15 天免登录。
const TOKEN_KEY = 'intence-admin-token';
const TOKEN_TTL = 15 * 24 * 60 * 60 * 1000;
function saveAdminToken(v) {
  localStorage.setItem(TOKEN_KEY, JSON.stringify({ token: v, exp: Date.now() + TOKEN_TTL }));
}
function clearAdminToken() { localStorage.removeItem(TOKEN_KEY); }
function loadAdminToken() {
  try {
    const raw = localStorage.getItem(TOKEN_KEY) || '';
    if (!raw) return '';
    let obj;
    try { obj = JSON.parse(raw); } catch { obj = { token: raw }; }
    if (!obj || !obj.token) return '';
    if (obj.exp && Date.now() > obj.exp) { clearAdminToken(); return ''; }
    return obj.token;
  } catch { return ''; }
}
function tokenHeader() {
  // 首屏拉 /api/session 时还不知道 authMode，但只要本地有 token 就带上：
  // 服务端只在配了 ADMIN_TOKEN 时才认它，其它模式不会受影响。
  const tk = loadAdminToken();
  return tk ? { 'x-admin-token': tk } : {};
}

// password = 日常用户名密码；token = 应急/脚本；bootstrap = token 通过后创建首个管理员
let loginMode = 'password';

function applyLoginChrome() {
  const tokenMode = loginMode === 'token';
  const bootstrapMode = loginMode === 'bootstrap';
  const elTitle = document.getElementById('login-title');
  const elHint = document.getElementById('login-hint');
  const elToken = document.getElementById('login-token');
  const elUser = document.getElementById('login-username');
  const elPass = document.getElementById('login-password');
  const elSubmit = document.getElementById('login-submit');
  const elFoot = document.getElementById('login-foot-hint');
  const elToggle = document.getElementById('login-token-toggle');
  if (elTitle) elTitle.textContent = bootstrapMode ? t('createAdmin') : (session.siteName || (tokenMode ? '站点后台' : t('login')));
  if (elHint) elHint.textContent = bootstrapMode ? t('bootstrapHint') : (session.siteTagline || (tokenMode ? t('loginTokenHint') : t('loginHint')));
  if (elToken) { elToken.hidden = !tokenMode; elToken.required = tokenMode; elToken.placeholder = t('adminToken'); }
  if (elUser) { elUser.hidden = tokenMode; elUser.placeholder = t('loginId'); elUser.value = bootstrapMode ? '' : 'admin'; }
  if (elPass) { elPass.hidden = tokenMode; elPass.required = !tokenMode; elPass.placeholder = t('password'); }
  if (elSubmit) elSubmit.textContent = bootstrapMode ? t('createAdmin') : (tokenMode ? t('enter') : t('login'));
  if (elFoot) elFoot.hidden = !tokenMode;
  if (elToggle) {
    elToggle.hidden = Boolean(session.bootstrapRequired) || tokenMode;
    elToggle.textContent = tokenMode ? t('backToPassword') : t('useToken');
  }

  // 站点有 logo 就换成图片：环境变量 SITE_LOGO 优先，其次登录品牌的 brand.logo
  const mark = document.getElementById('login-mark');
  if (mark) {
    let img = document.getElementById('login-logo');
    const logoUrl = session.siteLogo || session.brand?.logo || '';
    if (logoUrl) {
      if (!img) {
        img = document.createElement('img');
        img.id = 'login-logo';
        img.className = 'login-logo';
        img.alt = '';
        mark.parentNode.insertBefore(img, mark);
      }
      img.src = logoUrl;
      mark.hidden = true;
    } else {
      mark.hidden = false;
      if (img) img.remove();
    }
  }
}

function showLogin(msg) {
  elOverlay.hidden = false;
  document.getElementById('login-error').textContent = msg || '';
}
function finishLogin(data) {
  session.user = data?.user || null;
  session.authenticated = true;
  session.bootstrapRequired = false;
  elLogout.hidden = false;
  elOverlay.hidden = true;
  applyStaticI18n();
  bootData();
}
async function doLogin(e) {
  e.preventDefault();
  const errEl = document.getElementById('login-error');
  errEl.textContent = '';
  const tokenMode = loginMode === 'token';
  const bootstrapMode = loginMode === 'bootstrap';
  let url = 'api/login';
  let body;
  if (tokenMode) {
    body = { token: document.getElementById('login-token').value.trim() };
    if (!body.token) { errEl.textContent = t('loginError'); return; }
  } else {
    body = {
      username: document.getElementById('login-username')?.value || '',
      password: document.getElementById('login-password').value,
    };
    if (!body.username || !body.password) { errEl.textContent = t('loginError'); return; }
    if (bootstrapMode) { url = 'api/bootstrap'; body.token = loadAdminToken(); }
  }
  const headers = { 'Content-Type': 'application/json', ...(body.token ? { 'x-admin-token': body.token } : {}) };
  let res;
  try { res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) }); }
  catch { errEl.textContent = t('loginError'); return; }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { errEl.textContent = data.error || t('loginError'); return; }
  if (tokenMode) {
    saveAdminToken(body.token);
    if (data.bootstrapRequired) {
      loginMode = 'bootstrap';
      applyLoginChrome();
      showLogin();
      return;
    }
  }
  finishLogin(data);
}
async function doLogout() {
  clearAdminToken();
  try { await fetch('api/logout', { method: 'POST' }); } catch { /* 离线也允许退出 */ }
  session.authenticated = false;
  session.user = null;
  loginMode = session.bootstrapRequired ? 'token' : 'password';
  elNav.innerHTML = '';
  elPanel.innerHTML = '';
  showLogin();
}

// ---------------- 菜单 ----------------

function renderNav() {
  const isEditor = session.user?.role === 'editor';
  const items = manifest.items.filter((x) => x.enabled && !(isEditor && EDITOR_DENIED.has(x.slug)));
  const groups = new Map();
  for (const item of items) {
    const group = lang === 'en' ? (item.groupEn || item.group) : item.group;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(item);
  }
  const order = lang === 'en' ? GROUP_ORDER_EN : GROUP_ORDER;
  const names = [...groups.keys()].sort((a, b) => {
    const ai = order.indexOf(a), bi = order.indexOf(b);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || a.localeCompare(b);
  });
  elNav.innerHTML = names.map((name) => {
    const rows = groups.get(name).map((item) => {
      const label = lang === 'en' ? (item.nameEn || item.name) : item.name;
      return `<button class="nav-item ${item.slug === activeSlug ? 'active' : ''}" data-slug="${item.slug}">
        <span class="nav-label">${esc(label)}</span><span class="kind">${kindLabel(item.kind)}</span>
      </button>`;
    }).join('');
    // 「当前项目」由侧栏项目卡本身表示，不再单独渲染分组标题
    const title = (name === '当前项目' || name === 'Current project') ? '' : `<div class="group-title">${esc(name)}</div>`;
    return `<div class="group">${title}${rows}</div>`;
  }).join('');
  elNav.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.slug));
  });
}

function navigate(slug) {
  if (dirty && !confirm(t('discardLeave'))) return;
  activeSlug = slug;
  dirty = false;
  elNav.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.slug === slug));
  if (location.hash !== `#${slug}`) history.replaceState(null, '', `#${slug}`);
  const item = manifest.items.find((x) => x.slug === slug);
  showItem(item);
}

function showItem(item) {
  if (!item) return;
  elPanel.classList.remove('is-overview');
  document.getElementById('project-card').classList.remove('is-current');
  const name = lang === 'en' ? (item.nameEn || item.name) : item.name;
  elPanel.innerHTML = `
    <div class="panel-head">
      <h1>${esc(name)}</h1>
      <span class="slug" title="${t('slugTip')}">${esc(item.slug)}</span>
      <span class="kind">${kindLabel(item.kind)}</span>
      <span class="save-state" id="save-state"></span>
    </div>
    <div class="hint">${esc(t('selectHint'))}<span class="source">${t('target')}: <code>${esc(item.api || item.source || '—')}</code></span></div>
    <div id="editor"><div class="empty">${t('loading')}</div></div>`;
  loadEditor(item);
}

const visitSourceLabel = (key) => ({
  direct: t('visitDirect'), search: t('visitSearch'), social: t('visitSocial'), other: t('visitOther'),
}[key] || key);
function visitRankTable(rows, head, labelFn = (x) => x) {
  return rows.length
    ? `<table class="data-table"><thead><tr><th>${esc(head)}</th><th>${t('count')}</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(labelFn(r.name))}</td><td>${r.count}</td></tr>`).join('')}</tbody></table>`
    : `<div class="empty small">${esc(t('visitNoData'))}</div>`;
}
const VISIT_PERIODS = [
  ['today', 'visitPeriodToday'], ['yesterday', 'visitPeriodYesterday'],
  ['7d', 'visitPeriod7'], ['14d', 'visitPeriod14'], ['month', 'visitPeriodMonth'],
];
function visitPeriodSelect(current) {
  return `<select class="visit-period-select" id="ov-period" title="${esc(t('visitPeriod'))}">`
    + VISIT_PERIODS.map(([v, k]) => `<option value="${v}"${v === current ? ' selected' : ''}>${esc(t(k))}</option>`).join('')
    + '</select>';
}
function visitDetailNoteText(v) {
  const rangeViews = Number(v?.range?.views) || 0;
  const detailViews = Number(v?.detailViews) || 0;
  return detailViews < rangeViews ? t('visitDetailPartial') : '';
}

/** 概览：统计卡 + 最近文章 + 快捷入口（默认落地页） */
async function renderOverview(preloaded) {
  activeSlug = null;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  elPanel.classList.add('is-overview');
  elNav.querySelectorAll('.nav-item').forEach((b) => b.classList.remove('active'));
  document.getElementById('project-card').classList.add('is-current');
  elPanel.innerHTML = `<div class="panel-head">
      <h1>${esc(t('overview'))}</h1>
      ${session.user?.role === 'admin' && currentProjectInfo?.publishConfigured
        ? `<button class="btn-mini primary" id="publish-site" title="${esc(t('publishSiteHint'))}">${esc(t('publishSite'))}</button>` : ''}
    </div>
    <div id="ov-update" hidden></div>
    <div class="overview-stats" id="ov-stats"><div class="empty small">${esc(t('loading'))}</div></div>
    <div class="overview-cols">
      <div class="card"><h2>${esc(t('recentArticles'))}</h2><div id="ov-recent">${esc(t('loading'))}</div></div>
      <div class="card"><h2>${esc(t('quickEntry'))}</h2><div class="quick-grid" id="ov-quick"></div></div>
    </div>
    <div class="overview-visits" id="ov-visits" style="margin-top:14px"></div>
    ${session.user?.role === 'admin' && !adminIpsManagedInPanel() ? `<div id="ov-admin-ips" style="margin-top:14px"></div>` : ''}`;
  try {
    const d = preloaded || await api('/api/admin/overview');
    const c = d.counts || {};
    const stat = (k, v, sub) => `<div class="stat"><span class="stat-k">${esc(t(k))}</span><span class="stat-n">${esc(v)}</span><span class="stat-sub">${esc(sub || '')}</span></div>`;
    const stats = [
      stat('articles', c.articles ?? '—', t('ovArticlesSub', { n: c.published ?? 0 })),
      stat('stateScheduled', c.scheduled ?? '—', t('ovScheduledSub')),
    ];
    if (d.visits) {
      const rv = d.visits.range || {};
      stats.push(stat('visitors', rv.visitors ?? 0, t('visitPeriodToday')));
      stats.push(stat('views', rv.views ?? 0, t('visitPeriodToday')));
      const detailNote = `<span class="visit-detail-note">${esc(visitDetailNoteText(d.visits))}</span>`;
      const admin = session.user?.role === 'admin';
      const srcRows = d.visits.sources || [];
      const refRows = d.visits.referrers || [];
      const hasVisitData = (Number(d.visits.total?.views) || 0) + (Number(d.visits.range?.views) || 0) > 0;
      document.getElementById('ov-visits').innerHTML = `
        <div class="card">
          <div class="visit-head"><h2>${esc(t('visitSourcesTitle'))}${detailNote}</h2>
            ${admin && hasVisitData ? `<button class="text-btn" id="ov-visits-clear" title="${esc(t('visitClearHint'))}">${esc(t('visitClearShort'))}</button>` : ''}</div>
          ${srcRows.length || refRows.length
            ? `<div class="visit-block">${visitRankTable(srcRows, t('visitSources'), visitSourceLabel)}</div>
               <div class="visit-block">${visitRankTable(refRows, t('visitReferrers'))}</div>`
            : `<div class="empty small">${esc(t('visitNoData'))}</div>`}
        </div>
        <div class="card">
          <div class="visit-head"><h2>${esc(t('visitPages'))}${detailNote}</h2>${visitPeriodSelect(d.visits.period || 'today')}</div>
          <div id="ov-pages-body">${visitRankTable((d.visits.pages || []).slice(0, 10), t('visitPages'), (p) => p)}</div>
        </div>`;
      document.getElementById('ov-visits-clear')?.addEventListener('click', () => clearVisitStats());
      const sel = document.getElementById('ov-period');
      if (sel) sel.addEventListener('change', async () => {
        const body = document.getElementById('ov-pages-body');
        body.innerHTML = `<div class="empty small">${esc(t('loading'))}</div>`;
        try {
          const next = await api('/api/admin/visits?period=' + encodeURIComponent(sel.value));
          body.innerHTML = visitRankTable((next.pages || []).slice(0, 10), t('visitPages'), (p) => p);
          document.querySelectorAll('#ov-visits .visit-detail-note').forEach((n) => { n.textContent = visitDetailNoteText(next); });
        } catch (e) {
          body.innerHTML = `<div class="hint error">${esc(e.message)}</div>`;
        }
      });
    }
    renderUpdateBanner(document.getElementById('ov-update'));
    document.getElementById('ov-stats').innerHTML = stats.join('');
    if (session.user?.role === 'admin') renderAdminIps();
    document.getElementById('ov-recent').innerHTML = (d.recent || []).length
      ? `<div class="recent-list">${d.recent.map((a) => `<button class="recent-row" data-slug="${esc(a.slug)}">
          <span class="recent-title">${esc(a.title)}</span>
          <span class="recent-date">${esc(String(a.pubDate || '').slice(0, 10))}</span>
          ${a.scheduled ? `<span class="badge badge-scheduled">${t('stateScheduled')}</span>` : ''}
        </button>`).join('')}</div>`
      : `<div class="empty small">${esc(t('ovNoArticles'))}</div>`;
    document.querySelectorAll('.recent-row').forEach((b) => b.addEventListener('click', () => navigate('content-articles')));
  } catch (e) {
    document.getElementById('ov-stats').innerHTML = `<div class="hint error">${esc(e.message)}</div>`;
  }
  const quick = [
    ['content-articles', 'articles'], ['content-media', 'media'], ['content-pages', 'pages'],
    ['content-taxonomy', 'taxonomy'], ['config-site', 'siteInfo'], ['system-users', 'users'],
  ];
  document.getElementById('ov-quick').innerHTML = quick.map(([slug, key]) =>
    `<button class="quick-btn" data-slug="${esc(slug)}">${esc(t(key))}<span>→</span></button>`).join('');
  document.querySelectorAll('.quick-btn').forEach((b) => b.addEventListener('click', () => navigate(b.dataset.slug)));
  document.getElementById('publish-site')?.addEventListener('click', publishSite);
}

/** 清单里有没有「代码统计 → 统计清理」这一栏（有就把它从概览挪走，避免两处重复） */
function adminIpsManagedInPanel() {
  const item = (manifest?.items || []).find((x) => x.slug === 'system-codes' && x.enabled !== false);
  return Boolean(item && (item.tabs || []).some((tab) => tab.key === 'visitsAdmin'));
}

/** 「统计排除 IP」区块：列出规则、增删（登录后 IP 由后台自动记入） */
async function renderAdminIps(hostEl) {
  const host = hostEl || document.getElementById('ov-admin-ips');
  if (!host) return;
  const standalone = host.id === 'ov-admin-ips';
  try {
    const d = await api('/api/admin/admin-ips');
    const rules = d.rules || [];
    host.innerHTML = `${standalone ? `<h2>${esc(t('visitAdminIps'))}</h2><div class="card">` : ''}
      ${standalone ? '' : `<h3>${esc(t('visitAdminIps'))}</h3>`}
      <div id="ips-list">${rules.length
        ? rules.map((r) => `<div class="admin-ip-row"><code>${esc(r)}</code>
            <button class="btn-mini" data-ip="${esc(r)}" title="${esc(t('visitAdminIpsRemove'))}">×</button></div>`).join('')
        : `<div class="empty small">${esc(t('visitAdminIpsEmpty'))}</div>`}</div>
      <form id="ips-form" style="display:flex;gap:8px;margin-top:10px" autocomplete="off">
        <input class="input" name="rule" placeholder="43.172.0.0/16" size="30" required>
        <button class="btn-mini primary" type="submit">${esc(t('visitAdminIpsAdd'))}</button>
      </form>
      <p class="hint">${esc(t('visitAdminIpsHint'))}</p>
      ${standalone ? '</div>' : ''}`;
    host.querySelectorAll('#ips-list button[data-ip]').forEach((b) => b.addEventListener('click', async () => {
      try {
        await api('/api/admin/admin-ips/remove', { method: 'POST', body: JSON.stringify({ rule: b.dataset.ip }) });
        renderAdminIps(host);
      } catch (e) { alert(e.message); }
    }));
    host.querySelector('#ips-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const input = ev.currentTarget.elements.rule;
      try {
        await api('/api/admin/admin-ips/add', { method: 'POST', body: JSON.stringify({ rule: input.value }) });
        renderAdminIps(host);
      } catch (e) { alert(e.message); }
    });
  } catch (e) {
    host.innerHTML = `<div class="hint error">${esc(e.message)}</div>`;
  }
}

/** 清空当前项目的访客统计（概览与「代码统计 → 统计清理」共用） */
async function clearVisitStats(onDone) {
  if (session.user?.role !== 'admin' || !confirm(t('visitClearConfirm'))) return;
  try {
    const r = await api('/api/admin/visits/clear', { method: 'POST', body: JSON.stringify({}) });
    const rm = r.removed || {};
    alert(t('visitClearDone', { visitors: rm.visitors ?? 0, views: rm.views ?? 0 }));
    if (onDone) onDone();
    else renderOverview();
  } catch (e) { alert(e.message); }
}

async function publishSite() {
  const btn = document.getElementById('publish-site');
  if (!btn || !confirm(t('publishSiteConfirm'))) return;
  const original = btn.textContent;
  btn.disabled = true;
  btn.textContent = t('publishingSite');
  try {
    const r = await api('/api/admin/publish', { method: 'POST', body: JSON.stringify({}) });
    alert(r.unchanged || !r.changed
      ? t('publishNoChanges')
      : t('publishedSite', { n: r.changed, sha: String(r.sha || '').slice(0, 7) }));
  } catch (e) {
    alert(e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = original;
  }
}

function setSaveState(text, tone) {
  const el = document.getElementById('save-state');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'save-state ' + (tone || '');
}

function withProject(url) {
  if (!currentProject || !url.startsWith('/api/')) return url;
  if (url === '/api/session' || url === '/api/login' || url === '/api/logout') return url;
  return url + (url.includes('?') ? '&' : '?') + 'project=' + encodeURIComponent(currentProject);
}
async function api(url, options = {}) {
  // 相对路径：从 /managercenter/ 打开时请求落到 /managercenter/api/*，从 / 打开时落到 /api/*
  const res = await fetch(withProject(url).replace(/^\//, ''), {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...tokenHeader(), ...(options.headers || {}) },
    ...options,
  });
  if (res.status === 401) { showLogin(); throw new Error('unauthorized'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

async function loadEditor(item) {
  const box = document.getElementById('editor');
  if (session.user?.role === 'editor' && EDITOR_DENIED.has(item.slug)) {
    box.innerHTML = `<div class="hint error">${esc(t('userDenied'))}</div>`;
    return;
  }
  try {
    switch (item.slug) {
      case 'content-articles': {
        // 列表与项目信息并行取，列表先渲染；编辑器要用的类目/作者不在这里等
        const [list, project] = await Promise.all([
          api('/api/admin/articles'),
          api('/api/project').catch(() => null),
        ]);
        return renderArticles(box, list, project);
      }
      case 'content-media': return renderMedia(box);
      case 'content-types': return renderContentTypes(box);
      case 'content-deals': return renderDeals(box, await api('/api/admin/deals'));
      case 'content-affiliate': return renderTabs(box, item);
      case 'content-tools': return renderTools(box, await api('/api/admin/tools'));
      case 'content-pages': return renderPages(box, await api('/api/admin/pages'));
      case 'content-taxonomy': return renderTaxonomy(box, await api('/api/admin/taxonomy'), item);
      case 'config-site': return renderSite(box, item, await api('/api/admin/site'));
      case 'appearance-style': return renderStyle(box, item, await api('/api/admin/theme'));
      case 'appearance-header': return renderHeader(box, await api('/api/admin/nav'));
      case 'appearance-footer': return renderFooter(box, await api('/api/admin/footer'));
      case 'appearance-blocks': return renderBlocks(box, await api('/api/admin/blocks'));
      case 'content-comments': return renderComments(box, await api('/api/admin/comments'));
      case 'content-messages': return renderMessages(box, await api('/api/admin/messages'));
      case 'content-likes': return renderD1Stats(box, await api('/api/admin/likes'), 'likes');
      case 'content-clicks': return renderD1Stats(box, await api('/api/admin/clicks'), 'clicks');
      case 'system-redirects': return renderRedirects(box, await api('/api/admin/redirects'));
      case 'system-users': return renderUsers(box, await api('/api/admin/users'));
      case 'system-notfounds': return renderNotFounds(box, await api('/api/admin/notfounds'));
      case 'system-codes':
      case 'system-visits': return renderCodes(box, item, await api('/api/admin/codes'));
      default: box.innerHTML = `<div class="empty">${t('notConnected')}</div>`;
    }
  } catch (e) {
    if (e.message === 'unauthorized') return;
    const msg = e.status === 404 ? t('apiNotFound') : e.message;
    box.innerHTML = `<div class="hint error">${esc(msg)}</div>`;
  }
}

// ---------------- 媒体库（上传目录的图片列表 / 上传 / 引用检查 / 选图器） ----------------

async function renderMedia(box) {
  let query = '', page = 1, size = 30, total = 0, items = [];
  let view = localStorage.getItem('intence-media-view') === 'list' ? 'list' : 'grid';
  const sizes = [30, 50, 100];
  async function load() {
    const d = await api(`/api/admin/media?offset=${(page - 1) * size}&limit=${size}&q=${encodeURIComponent(query)}`);
    items = d.items || []; total = d.total || 0;
  }
  function tile(x) {
    if (view === 'list') {
      return `<div class="media-row" data-url="${esc(x.url)}">
        <img class="media-row-thumb" src="${esc(x.url)}" alt="" loading="lazy" />
        <div class="media-row-info"><div class="media-name">${esc(x.title || x.name)}</div>
          <div class="media-meta">${esc(x.name)} · ${(x.bytes / 1024).toFixed(1)} KB · ${esc(String(x.mtime).slice(0, 10))}</div></div>
        <button class="btn-mini media-view" data-url="${esc(x.url)}">${t('view')}</button>
      </div>`;
    }
    return `<div class="media-tile" data-url="${esc(x.url)}">
      <div class="media-thumb"><img src="${esc(x.url)}" alt="${esc(x.alt || x.name)}" loading="lazy" /></div>
      <div class="media-name" title="${esc(x.name)}">${esc(x.title || x.name)}</div>
      <div class="media-meta">${(x.bytes / 1024).toFixed(1)} KB · ${esc(String(x.mtime).slice(0, 10))}</div>
      <button class="btn-mini media-view" data-url="${esc(x.url)}">${t('view')}</button>
    </div>`;
  }
  function draw() {
    const pages = Math.max(1, Math.ceil(total / size));
    page = Math.min(Math.max(1, page), pages);
    box.innerHTML = `
      <div class="toolbar">
        <input class="search" id="media-search" placeholder="${t('mediaSearch')}" value="${esc(query)}" />
        <button class="btn-mini primary" id="media-upload">+ ${t('mediaUpload')}</button>
        <input type="file" id="media-file" accept="image/*" multiple style="display:none" />
        <span class="count">${total}</span>
        <span class="spacer"></span>
        <div class="view-switch" role="group" aria-label="${esc(t('mediaView'))}">
          <button class="btn-mini ${view === 'grid' ? 'active' : ''}" data-view="grid">${t('mediaGrid')}</button>
          <button class="btn-mini ${view === 'list' ? 'active' : ''}" data-view="list">${t('mediaList')}</button>
        </div>
      </div>
      <div class="hint">${esc(t('selectHint'))}</div>
      ${items.length ? `<div class="${view === 'grid' ? 'media-grid' : 'media-list'}">${items.map(tile).join('')}</div>` : `<div class="empty">${t(query ? 'noCategoryMatch' : 'mediaEmpty')}</div>`}
      <div class="pager">
        <span class="pager-info">${total} · ${page}/${pages}</span>
        <button class="btn-mini" data-mp="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${t('prevPage')}</button>
        <button class="btn-mini" data-mp="${page + 1}" ${page >= pages ? 'disabled' : ''}>${t('nextPage')}</button>
        <label class="pager-size">${t('perPage')}<select id="media-size">${sizes.map((n) => `<option value="${n}" ${n === size ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>`;
    const search = box.querySelector('#media-search');
    search.addEventListener('input', async () => {
      query = search.value; page = 1; const pos = search.selectionStart;
      await load(); draw();
      const s2 = box.querySelector('#media-search'); s2.focus(); s2.setSelectionRange(pos, pos);
    });
    box.querySelector('#media-upload').addEventListener('click', () => box.querySelector('#media-file').click());
    box.querySelector('#media-file').addEventListener('change', async (e) => {
      const files = [...(e.target.files || [])].filter((f) => f.type.startsWith('image/'));
      e.target.value = '';
      if (!files.length) return;
      const prepared = [];
      for (const f of files) {
        try { prepared.push({ name: f.name, data: await artCompress(f) }); }
        catch (err) { setSaveState(t('compressFail', { name: f.name, msg: err.message }), 'err'); return; }
      }
      try {
        setSaveState(t('saving'), '');
        await api('/api/admin/media/upload', { method: 'POST', body: JSON.stringify({ images: prepared }) });
        setSaveState(t('saved'), 'ok'); await load(); draw();
      } catch (err) { setSaveState(err.message, 'err'); }
    });
    box.querySelectorAll('[data-mp]').forEach((b) => b.addEventListener('click', async () => {
      page = Number(b.dataset.mp); await load(); draw();
    }));
    box.querySelector('#media-size').addEventListener('change', async (e) => {
      size = Number(e.target.value) || 30; page = 1; await load(); draw();
    });
    box.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
      view = b.dataset.view;
      localStorage.setItem('intence-media-view', view);
      draw();
    }));
    box.querySelectorAll('.media-view').forEach((b) => b.addEventListener('click', () => openMediaDetail(b.dataset.url, async () => { await load(); draw(); })));
  }
  await load(); draw();
}

/** 媒体详情：大图 + title/alt/caption 编辑 + 删除（引用检查后确认） */
function openMediaDetail(url, onChange) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal media-detail">
    <div class="modal-head"><strong>${esc(t('mediaDetail'))}</strong><button class="btn-mini" data-xclose>✕</button></div>
    <div class="media-detail-body">
      <div class="media-detail-preview"><img src="${esc(url)}" alt="" /></div>
      <div class="media-detail-fields">
        <div class="art-field"><label>${t('mediaUrl')}</label>
          <div class="slug-row"><input data-mu readonly value="${esc(url)}" /><button class="btn-mini" id="md-copy-url">${t('copyUrl')}</button></div>
        </div>
        <div class="art-field"><label>${t('mediaTitle')}</label><input data-mf="title" /></div>
        <div class="art-field"><label>${t('mediaAlt')}</label><input data-mf="alt" /></div>
        <div class="art-field"><label>${t('mediaCaption')}</label><textarea data-mf="caption" rows="3"></textarea></div>
        <div class="art-field"><label>${t('mediaUsage')}</label><div id="md-refs" class="field-hint">${esc(t('loading'))}</div></div>
      </div>
    </div>
    <div class="modal-foot">
      <button class="btn-mini danger" id="md-del">${t('delete')}</button>
      <span class="spacer"></span>
      <button class="btn-mini" data-xclose>${t('cancel')}</button>
      <button class="btn-mini primary" id="md-save">${t('save')}</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);
  function close() { overlay.remove(); document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  overlay.querySelectorAll('[data-xclose]').forEach((b) => b.addEventListener('click', close));
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey);

  overlay.querySelector('#md-copy-url').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(url);
      const original = btn.textContent;
      btn.textContent = t('copyDone');
      setTimeout(() => { btn.textContent = original; }, 1500);
    } catch (err) { setSaveState(err.message, 'err'); }
  });

  const refsEl = overlay.querySelector('#md-refs');
  api(`/api/admin/media/meta?url=${encodeURIComponent(url)}`).then((m) => {
    overlay.querySelectorAll('[data-mf]').forEach((inp) => { inp.value = m[inp.dataset.mf] || ''; });
  }).catch((e) => { refsEl.textContent = e.message; });
  api(`/api/admin/media/usage?url=${encodeURIComponent(url)}`).then((d) => {
    const refs = d.refs || [];
    refsEl.innerHTML = refs.length
      ? esc(refs.map((r) => `${r.type} / ${r.title} (${r.slug})`).join('、'))
      : esc(t('mediaNoUsage'));
  }).catch((e) => { refsEl.textContent = e.message; });

  overlay.querySelector('#md-save').addEventListener('click', async () => {
    const fields = {};
    overlay.querySelectorAll('[data-mf]').forEach((inp) => { fields[inp.dataset.mf] = inp.value; });
    try {
      await api('/api/admin/media/meta', { method: 'PUT', body: JSON.stringify({ url, ...fields }) });
      setSaveState(t('saved'), 'ok'); close(); onChange?.();
    } catch (e) { setSaveState(e.message, 'err'); }
  });
  overlay.querySelector('#md-del').addEventListener('click', async () => {
    if (!confirm(t('mediaDeleteConfirm'))) return;
    async function del(force) {
      try {
        const r = await api('/api/admin/media', { method: 'DELETE', body: JSON.stringify({ url, force }) });
        if (r.removed) setSaveState(t('mediaDeleted'), 'ok');
        close(); onChange?.();
      } catch (err) {
        if (err.status === 409 && !force) {
          const list = (err.data?.refs || err.refs || []).map((x) => `· ${x.type} / ${x.title} (${x.slug})`).join('\n');
          if (confirm(`${t('mediaRefs')}\n${list}\n\n${t('mediaForceDelete')}?`)) return del(true);
        }
        setSaveState(err.message, 'err');
      }
    }
    await del(false);
  });
}

/** 弹窗选图：搜索 + 分页 + 缩略图，选中回填 URL */
function openMediaPicker(onPick) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal media-modal">
    <div class="modal-head"><strong>${t('mediaPickTitle')}</strong><button class="btn-mini" data-mclose>✕</button></div>
    <div class="toolbar"><input class="search" data-mq placeholder="${t('mediaSearch')}" /><span class="count" data-mcount></span></div>
    <div class="media-modal-body" data-mbody><div class="empty">${t('loading')}</div></div>
    <div class="pager" data-mpager></div>
  </div>`;
  document.body.appendChild(overlay);
  const body = overlay.querySelector('[data-mbody]');
  let q = '', page = 1, size = 30, total = 0;
  async function draw() {
    const d = await api(`/api/admin/media?offset=${(page - 1) * size}&limit=${size}&q=${encodeURIComponent(q)}`);
    total = d.total || 0;
    const pages = Math.max(1, Math.ceil(total / size));
    page = Math.min(Math.max(1, page), pages);
    overlay.querySelector('[data-mcount]').textContent = String(total);
    body.innerHTML = (d.items || []).length
      ? `<div class="media-grid">${d.items.map((x) => `<button class="media-tile pick" data-url="${esc(x.url)}" data-name="${esc(x.name)}">
          <span class="media-thumb"><img src="${esc(x.url)}" alt="${esc(x.name)}" loading="lazy" /></span>
          <span class="media-name">${esc(x.name)}</span></button>`).join('')}</div>`
      : `<div class="empty">${t('mediaEmpty')}</div>`;
    body.querySelectorAll('[data-url]').forEach((b) => b.addEventListener('click', () => {
      onPick(b.dataset.url, b.dataset.name);
      close();
    }));
    overlay.querySelector('[data-mpager]').innerHTML = `<button class="btn-mini" data-go="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${t('prevPage')}</button>
      <span class="pager-info">${page}/${pages}</span>
      <button class="btn-mini" data-go="${page + 1}" ${page >= pages ? 'disabled' : ''}>${t('nextPage')}</button>`;
    overlay.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { page = Number(b.dataset.go); draw(); }));
  }
  const input = overlay.querySelector('[data-mq]');
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { q = input.value; page = 1; draw(); }, 200);
  });
  function close() { overlay.remove(); document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  overlay.querySelector('[data-mclose]').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey);
  draw().catch((e) => { body.innerHTML = `<div class="hint error">${esc(e.message)}</div>`; });
}

/** 给一组 input 挂「从媒体库选」按钮；用 data-media-input 标记，不依赖具体编辑器 */
function bindMediaPickers(root) {
  root.querySelectorAll('[data-media-input]').forEach((input) => {
    if (input.parentElement.querySelector('.media-pick-btn')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-mini media-pick-btn';
    btn.textContent = t('mediaPick');
    btn.addEventListener('click', () => openMediaPicker((url) => {
      input.value = url;
      dirty = true;
      setSaveState(t('mediaSelected', { url }), 'ok');
    }));
    input.insertAdjacentElement('afterend', btn);
  });
}

// ---------------- 用户管理（admin only） ----------------

async function renderUsers(box, data) {
  let rows = (data.users || []).slice();
  let editing = null;
  const roleName = (r) => t(r === 'admin' ? 'roleAdmin' : 'roleEditor');
  function drawList() {
    box.innerHTML = `
      <div class="toolbar"><button class="btn-mini primary" id="user-add">+ ${t('userNew')}</button>
        <span class="count">${rows.length}</span></div>
      <div class="hint">${esc(t('userHint'))}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('userName')}</th><th>${t('displayName')}</th><th>${t('userEmail')}</th><th>${t('userRole')}</th><th>${t('date')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${rows.map((u, i) => `<tr>
        <td>${avatarHtml(u.username)}<span class="row-name" style="display:inline">${esc(u.username)}</span></td>
        <td>${esc(u.name || u.username)}</td>
        <td class="sub">${u.email ? `<a class="row-link" href="mailto:${esc(u.email)}">${esc(u.email)}</a>` : '—'}</td>
        <td>${roleName(u.role)}</td><td class="sub">${esc(String(u.createdAt || '').slice(0, 10))}</td>
        <td class="nowrap"><button class="btn-mini" data-ue="${i}">${t('edit')}</button>
          <button class="btn-mini danger" data-ud="${i}">${t('delete')}</button></td>
      </tr>`).join('')}</tbody></table></div>`;
    box.querySelector('#user-add').addEventListener('click', () => { editing = { username: '', password: '', role: 'editor', name: '', bio: '', email: '' }; drawEditor(); });
    box.querySelectorAll('[data-ue]').forEach((b) => b.addEventListener('click', () => {
      editing = { ...rows[Number(b.dataset.ue)], password: '' }; drawEditor();
    }));
    box.querySelectorAll('[data-ud]').forEach((b) => b.addEventListener('click', async () => {
      const u = rows[Number(b.dataset.ud)];
      if (!confirm(`${t('delete')} ${u.username}?`)) return;
      try {
        const r = await api('/api/admin/users', { method: 'DELETE', body: JSON.stringify({ username: u.username }) });
        rows = r.users || rows.filter((x) => x.username !== u.username);
        setSaveState(t('saved'), 'ok'); drawList();
      } catch (e) { setSaveState(e.message, 'err'); }
    }));
  }
  function drawEditor() {
    const u = editing;
    box.innerHTML = `
      <div class="detail-head"><button class="btn-mini" id="user-back">← ${t('backList')}</button>
        <h2>${u.username ? t('edit') + ' · ' + esc(u.username) : t('userNew')}</h2><span class="spacer"></span>
        <button class="btn primary" id="user-save">${t('save')}</button></div>
      <div class="card art-fields" style="max-width:520px;margin-top:16px">
        <div class="art-field"><label>${t('userName')}</label><input id="u-name" value="${esc(u.username)}" ${u.username ? 'readonly' : ''} /></div>
        <div class="art-field"><label>${t('displayName')}</label><input id="u-display" value="${esc(u.name || '')}" placeholder="${esc(u.username || t('displayName'))}" /></div>
        <div class="art-field"><label>${t('userEmail')}</label><input id="u-email" type="email" value="${esc(u.email || '')}" placeholder="name@example.com" /><div class="field-hint">${t('userEmailHint')}</div></div>
        <div class="art-field"><label>${t('bio')}</label><textarea id="u-bio" rows="3">${esc(u.bio || '')}</textarea></div>
        <div class="art-field"><label>${t('userPassword')}</label><input type="password" id="u-pass" value="" /></div>
        <div class="art-field"><label>${t('userRole')}</label><select id="u-role">
          <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>${t('roleAdmin')}</option>
          <option value="editor" ${u.role === 'editor' ? 'selected' : ''}>${t('roleEditor')}</option></select></div>
        <div class="form-actions"><button class="btn primary" id="u-save2">${t('save')}</button></div>
      </div>`;
    const save = async () => {
      const payload = { username: document.getElementById('u-name').value.trim(),
        name: document.getElementById('u-display').value.trim(),
        email: document.getElementById('u-email').value.trim(),
        bio: document.getElementById('u-bio').value.trim(),
        password: document.getElementById('u-pass').value, role: document.getElementById('u-role').value };
      try {
        await api('/api/admin/users', { method: editing.username ? 'PUT' : 'POST', body: JSON.stringify({ user: payload }) });
        rows = (await api('/api/admin/users')).users || [];
        editing = null; setSaveState(t('saved'), 'ok'); drawList();
      } catch (e) { setSaveState(e.message, 'err'); }
    };
    box.querySelector('#user-back').addEventListener('click', drawList);
    box.querySelector('#user-save').addEventListener('click', save);
    box.querySelector('#u-save2').addEventListener('click', save);
  }
  drawList();
}

// ---------------- 历史版本：列表 / 行级 diff / 回滚 ----------------

function lineDiff(a, b) {
  const x = String(a ?? '').split('\n'), y = String(b ?? '').split('\n');
  let head = 0;
  while (head < x.length && head < y.length && x[head] === y[head]) head++;
  let tail = 0;
  while (tail < x.length - head && tail < y.length - head && x[x.length - 1 - tail] === y[y.length - 1 - tail]) tail++;
  const out = [];
  for (let i = 0; i < head; i++) out.push('  ' + x[i]);
  for (let i = head; i < x.length - tail; i++) out.push('- ' + x[i]);
  for (let i = head; i < y.length - tail; i++) out.push('+ ' + y[i]);
  for (let i = x.length - tail; i < x.length; i++) out.push('  ' + x[i]);
  return out.join('\n');
}

async function openHistory({ type, slug, currentText = '', onRestored }) {
  if (!slug) { setSaveState(t('slugRequired'), 'err'); return; }
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal history-modal">
    <div class="modal-head"><strong>${t('history')} · ${esc(slug)}</strong><button class="btn-mini" data-hclose>✕</button></div>
    <div class="history-body"><div class="history-list" data-hlist>${t('loading')}</div><div class="history-doc" data-hdoc></div></div>
  </div>`;
  document.body.appendChild(overlay);
  const listEl = overlay.querySelector('[data-hlist]');
  const docEl = overlay.querySelector('[data-hdoc]');
  function close() { overlay.remove(); document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  overlay.querySelector('[data-hclose]').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey);
  try {
    const data = await api(`/api/admin/revisions?type=${encodeURIComponent(type)}&slug=${encodeURIComponent(slug)}`);
    const revs = data.revisions || [];
    listEl.innerHTML = revs.length
      ? revs.map((r) => `<button class="history-item" data-id="${esc(r.id)}">${esc(r.id.slice(0, 19).replace('T', ' '))}<span>${r.bytes} B</span></button>`).join('')
      : `<div class="empty small">${t('historyEmpty')}</div>`;
    listEl.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', async () => {
      listEl.querySelectorAll('.history-item').forEach((x) => x.classList.toggle('active', x === b));
      try {
        const r = await api(`/api/admin/revisions/revision?type=${encodeURIComponent(type)}&slug=${encodeURIComponent(slug)}&id=${encodeURIComponent(b.dataset.id)}`);
        const title = esc(r.id.slice(0, 19).replace('T', ' '));
        docEl.innerHTML = `<div class="toolbar"><strong>${title}</strong><button class="btn-mini primary" id="h-restore">${t('historyRestore')}</button></div>
          <div class="section-title">${t('historyDiff')}</div><pre class="diff">${esc(lineDiff(currentText, r.content))}</pre>
          <div class="section-title">${t('source')}</div><pre class="diff">${esc(r.content)}</pre>`;
        docEl.querySelector('#h-restore').addEventListener('click', async () => {
          if (!confirm(t('historyRestoreConfirm'))) return;
          try {
            await api('/api/admin/revisions/restore', { method: 'POST',
              body: JSON.stringify({ type, slug, id: r.id }) });
            close(); setSaveState(t('saved'), 'ok'); onRestored?.();
          } catch (e) { setSaveState(e.message, 'err'); }
        });
      } catch (e) { docEl.innerHTML = `<div class="hint error">${esc(e.message)}</div>`; }
    }));
  } catch (e) { listEl.innerHTML = `<div class="hint error">${esc(t('historyLoadFail') + e.message)}</div>`; }
}

// ---------------- 文章 ----------------

let ART_MODE = 'preview';
let ART_CURRENT = null;

function artNow() {
  const d = new Date(Date.now() + 8 * 3600000);
  return d.toISOString().slice(0, 19) + '+08:00';
}
/** frontmatter 的 ISO(+08:00) ↔ datetime-local 输入框（按 +08:00 解释，避免浏览器时区差） */
function dateToLocalInput(v) {
  const s = String(v || '').trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  return m ? `${m[1]}T${m[2]}` : s.slice(0, 16);
}
function localInputToDate(v) {
  const s = String(v || '').trim();
  if (!s) return artNow();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?/);
  if (!m) return artNow();
  return `${m[1]}T${m[2]}:${m[3] || '00'}+08:00`;
}
function artNowPlusDay() {
  const d = new Date(Date.now() + 8 * 3600000 + 86400000);
  return d.toISOString().slice(0, 19) + '+08:00';
}
function isFutureDate(v) {
  const s = String(v || '').trim();
  if (!s) return false;
  const t = Date.parse(/[+-]\d{2}:\d{2}$|Z$/.test(s) ? s : s.replace(' ', 'T') + '+08:00');
  return Number.isFinite(t) && t > Date.now();
}
function artParse(md) {
  const text = String(md || '').replace(/^\uFEFF/, '');
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) throw new Error(t('noFrontmatter'));
  const data = {};
  let listKey = null;
  const list = [];
  const flush = () => { if (listKey) data[listKey] = list.slice(); listKey = null; list.length = 0; };
  for (const line of m[1].split(/\r?\n/)) {
    const item = line.match(/^\s+[-*]\s+(.*)$/);
    if (item && listKey) { list.push(String(item[1]).replace(/^['"]|['"]$/g, '')); continue; }
    flush();
    const t = line.trim();
    const i = t.indexOf(':');
    if (i < 1) continue;
    const key = t.slice(0, i).trim();
    const raw = t.slice(i + 1).trim();
    if (!raw) { listKey = key; continue; }
    if (raw === 'true') data[key] = true;
    else if (raw === 'false') data[key] = false;
    else if (raw.startsWith('[')) {
      try { data[key] = JSON.parse(raw); }
      catch { data[key] = raw.slice(1, -1).split(',').map((x) => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean); }
    } else data[key] = raw.replace(/^['"]|['"]$/g, '').replace(/""/g, '"');
  }
  flush();
  return { data, body: text.slice(m[0].length) };
}
function artMakeMd(data, body) {
  const order = ['title', 'description', 'pubDate', 'updatedDate', 'category', 'categories', 'tags', 'keywords', 'seoTitle', 'noindex', 'canonical', 'image', 'author', 'sidebar', 'draft'];
  const lines = [];
  for (const k of order) {
    if (!(k in data) || data[k] === undefined) continue;
    const v = data[k];
    lines.push(`${k}: ${typeof v === 'boolean' || typeof v === 'number' ? v : JSON.stringify(v)}`);
  }
  return `---\n${lines.join('\n')}\n---\n\n${String(body || '').replace(/^\n+/, '').replace(/\s*$/, '')}\n`;
}
function artSlugFromTitle(title) {
  return String(title || '').replace(/[\\/:*?"<>|]/g, '').trim().replace(/\s+/g, '-').slice(0, 120) || 'untitled';
}

// ---- 图片上传（图床模式）：压缩 → 占位符插入 → 批量上传 → URL 回填 ----

function artCompress(file) {
  return new Promise((resolve, reject) => {
    // favicon / logo 要保持原文件名与格式，不能被浏览器重编码成 webp
    if (file.type === 'image/gif' || file.type === 'image/svg+xml' || /favicon|logo/i.test(file.name || '')) {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ''));
      fr.onerror = reject;
      fr.readAsDataURL(file);
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, 1600 / (img.width || 1600));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/webp', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(t('imageDecodeFail'))); };
    img.src = url;
  });
}

function artInsertText(text) {
  const ta = document.getElementById('a-body');
  if (!ta) return;
  if (ART_MODE !== 'source') {
    // 预览模式下没有光标位置，追加到正文末尾
    const cur = ta.value || '';
    ta.value = cur + (cur && !/\n$/.test(cur) ? '\n\n' : '') + text + '\n';
    return;
  }
  const s = ta.selectionStart ?? ta.value.length;
  const e = ta.selectionEnd ?? s;
  ta.value = ta.value.slice(0, s) + text + ta.value.slice(e);
  ta.selectionStart = ta.selectionEnd = s + text.length;
  ta.focus();
}

let ART_UPLOAD_SEQ = 0;
const ART_UPLOAD_INFLIGHT = [];

/** 等待进行中的图片上传完成，避免保存时把占位符写进 md */
async function artWaitUploads() {
  while (ART_UPLOAD_INFLIGHT.length) await Promise.allSettled(ART_UPLOAD_INFLIGHT.slice());
}

function artUploadInfo(text) {
  const el = document.getElementById('art-upload-info');
  if (el && text !== undefined) el.textContent = text;
}

function artReplaceRef(ref, url) {
  const ta = document.getElementById('a-body');
  if (ta && ta.value && ref) ta.value = ta.value.split(ref).join(url);
}

/**
 * 批量上传图片：
 * - refs[i] 有值：替换该占位符/本地路径（粘贴用占位符、导入 md 用原路径）
 * - refs[i] 为空：在光标处插入 ![name](占位符)，上传完成后回填 URL
 */
function artQueueImages(files, refs = []) {
  const list = [...files].filter((f) => f.type.startsWith('image/'));
  if (!list.length) return Promise.resolve([]);
  if (dirty === false) dirty = true;
  const slots = list.map((f, i) => {
    let ref = refs[i] || '';
    if (!ref) {
      ref = `__art_uploading_${++ART_UPLOAD_SEQ}__`;
      artInsertText(`![${f.name.replace(/\.[^.]+$/, '')}](${ref})`);
    }
    return { file: f, name: f.name, ref };
  });
  const job = (async () => {
    const prepared = [];
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      try {
        artUploadInfo(t('compressing', { name: s.name, i: i + 1, n: slots.length }));
        prepared.push({ name: s.name, data: await artCompress(s.file), ref: s.ref });
      } catch (e) {
        artUploadInfo(t('compressFail', { name: s.name, msg: e.message }));
      }
    }
    if (!prepared.length) return [];
    try {
      artUploadInfo(t('uploadingImages', { n: prepared.length }));
      const r = await api('/api/admin/articles/upload-local', {
        method: 'POST',
        body: JSON.stringify({ images: prepared.map((x) => ({ name: x.name, data: x.data })) }),
      });
      const urls = r.urls || (r.url ? [r.url] : []);
      for (let i = 0; i < prepared.length; i++) artReplaceRef(prepared[i].ref, urls[i] || '');
      artUploadInfo(t('uploadedImages', { n: urls.filter(Boolean).length }));
      setTimeout(() => artUploadInfo(''), 6000);
      return urls;
    } catch (e) {
      artUploadInfo(t('uploadFail', { msg: e.message }));
      return [];
    }
  })();
  ART_UPLOAD_INFLIGHT.push(job);
  job.finally(() => {
    const i = ART_UPLOAD_INFLIGHT.indexOf(job);
    if (i >= 0) ART_UPLOAD_INFLIGHT.splice(i, 1);
  });
  return job;
}

function artUploadCover(file) {
  return (async () => {
    try {
      artUploadInfo(t('compressingCover'));
      const data = await artCompress(file);
      artUploadInfo(t('uploadingCover'));
      const r = await api('/api/admin/articles/upload-local', {
        method: 'POST', body: JSON.stringify({ images: [{ name: file.name, data }] }),
      });
      const url = r.url || (r.urls && r.urls[0]) || '';
      if (url) {
        const inp = document.getElementById('a-image');
        if (inp) inp.value = url;
        dirty = true;
        artUploadInfo(t('coverUploaded'));
        setTimeout(() => artUploadInfo(''), 6000);
      }
    } catch (e) {
      artUploadInfo(t('coverUploadFail', { msg: e.message }));
    }
  })();
}

// ---------------- 作者管理（dataDir/authors.json） ----------------

let AUTHOR_NAMES = null;
async function getAuthorNames() {
  if (!AUTHOR_NAMES) {
    try { AUTHOR_NAMES = (await api('/api/admin/authors')).names || []; }
    catch { AUTHOR_NAMES = []; }
  }
  return AUTHOR_NAMES;
}


async function renderArticles(box, data, projectInfoArg) {
  let articles = data.articles.slice();
  let query = '';
  const projectInfo = projectInfoArg || { siteUrl: '', uploadDir: '', articles: { mode: 'github' } };
  const mode = projectInfo.articles?.mode || 'github';
  const isLocal = mode === 'local';
  /** 已发布文章才有前台页面：站点 URL + slug/ */
  const articleHref = (a) => {
    if (!projectInfo.siteUrl || a.source !== 'repo') return '';
    try { return new URL(encodeURIComponent(a.slug) + '/', String(projectInfo.siteUrl).replace(/\/?$/, '/')).href; }
    catch { return ''; }
  };
  // 类目/作者只在编辑器里用：列表不等待它们，打开文章时再并行加载
  let taxonomy = { categories: [], tags: [] };
  let authorList = [];
  let editorDepsP = null;
  function ensureEditorDeps() {
    if (!editorDepsP) {
      editorDepsP = Promise.all([
        api('/api/taxonomy').then((x) => { taxonomy = x || { categories: [], tags: [] }; }).catch(() => {}),
        getAuthorNames().then((x) => { authorList = x || []; }).catch(() => {}),
      ]);
    }
    return editorDepsP;
  }
  // 编辑态：主类目（单选）与附加类目（多选）共用这份数据
  let extraCats = [];

  function drawList() {
    const shown = query ? articles.filter((a) => (a.title + a.slug).toLowerCase().includes(query.toLowerCase())) : articles;
    const info = paginate('articles', shown);
    box.innerHTML = `
      <div class="toolbar">
        <button class="btn-mini primary" id="art-new">+ ${t('newArticle')}</button>
        <button class="btn-mini" id="art-refresh">${t('refresh')}</button>
        <input class="search" id="art-search" placeholder="${t('filterTitleSlug')}" value="${esc(query)}" />
        <span class="count">${shown.length} / ${articles.length}</span>
      </div>
      <div class="hint">${t(isLocal ? 'modeLocalHint' : 'modeGithubHint')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th class="col-title">${t('articleTitle')}</th><th>slug</th><th>${t('category')}</th><th>${t('pubDate')}</th><th>${t('status')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((a) => `
        <tr data-slug="${esc(a.slug)}">
          <td class="col-title">${articleHref(a) ? `<a class="row-name" href="${esc(articleHref(a))}" target="_blank" rel="noopener" title="${esc(t('openFrontend'))}">${esc(a.title)}</a>` : esc(a.title)}</td>
          <td><code>${esc(a.slug)}</code></td>
          <td>${esc(a.category || '')}</td>
          <td class="nowrap">${esc(String(a.pubDate || '').slice(0, 10))}</td>
          <td class="nowrap">${a.scheduled ? `<span class="badge badge-scheduled">${t('stateScheduled')}</span> ` : ''}${a.source === 'repo' ? `<span class="badge">${t('statePublished')}</span>` : `<span class="status status-pending">${t('stateDraft')}</span>`}${a.hasDraft ? ' <span class="badge">' + t('hasDraft') + '</span>' : ''}</td>
          <td class="nowrap actions">
            <button class="btn-mini" data-act="edit">${t('edit')}</button>
            <button class="btn-mini danger" data-act="del">${t('delete')}</button>
          </td>
        </tr>`).join('')}</tbody></table></div>
      ${pagerHtml('articles', info, query ? t('filteredNote', { count: articles.length }) : '')}`;
    bindPager(box, 'articles', drawList);
    const search = document.getElementById('art-search');
    search.addEventListener('input', () => {
      query = search.value;
      pageState.articles = 1;
      const pos = search.selectionStart;
      drawList();
      const s2 = document.getElementById('art-search');
      s2.focus(); s2.setSelectionRange(pos, pos);
    });
    document.getElementById('art-new').addEventListener('click', () => openEditor(null));
    document.getElementById('art-refresh').addEventListener('click', async () => {
      articles = (await api('/api/admin/articles')).articles;
      drawList();
    });
    box.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
      const slug = b.closest('tr').dataset.slug;
      if (b.dataset.act === 'edit') openEditor(slug);
      else if (confirm(`${t('delete')} ${slug}?`)) {
        try {
          await api('/api/admin/articles', { method: 'DELETE', body: JSON.stringify({ slug }) });
          articles = articles.filter((a) => a.slug !== slug);
          setSaveState(t('saved'), 'ok');
          drawList();
        } catch (e) { setSaveState(e.message, 'err'); }
      }
    }));
  }

  async function openEditor(slug) {
    const depsP = ensureEditorDeps();
    let md = '', source = 'none', draft = null;
    if (slug) {
      const r = await api('/api/admin/articles?slug=' + encodeURIComponent(slug));
      md = r.md; source = r.source; draft = r.draft;
    } else {
      md = artMakeMd({ title: '', description: '', pubDate: artNow(), category: '', categories: [], tags: [], keywords: [], author: '', sidebar: true, draft: false }, '');
    }
    await depsP;
    let parsed;
    try { parsed = artParse(md); }
    catch (e) { setSaveState(e.message, 'err'); return; }
    ART_CURRENT = { slug: slug || '', source, draft, body: parsed.body, data: parsed.data };
    ART_MODE = parsed.body.trim() ? 'preview' : 'source';
    drawEditor();
  }

  function drawEditor() {
    const d = ART_CURRENT.data;
    const arr = (v) => Array.isArray(v) ? v.join(', ') : '';
    const canUpload = Boolean(projectInfo.uploadDir);
    box.innerHTML = `
      <div class="art-head">
        <button class="btn-mini" id="art-back">← ${t('backList')}</button>
        <button class="btn-mini" id="art-import-md">${t('importMd')}</button>
        <button class="btn-mini" id="art-history">${t('history')}</button>
        <input type="file" id="art-import-file" accept=".md,.markdown,.txt" style="display:none" />
        <span class="spacer"></span>
        <button class="btn-mini" id="art-draft">${t('saveDraft')}</button>
        <button class="btn-mini primary" id="art-publish">${ART_CURRENT.source === 'repo' || ART_CURRENT.draft?.publishedAt ? t('update') : t('publish')}</button>
      </div>
      <div class="art-grid">
        <div class="art-main">
          <div class="card art-fields">
            <div class="art-field"><label>${t('articleTitle')}</label><input id="a-title" value="${esc(d.title || '')}" /></div>
            <div class="art-field"><label>${t('articleSlug')}</label><div class="slug-row"><input id="a-slug" value="${esc(ART_CURRENT.slug)}" /><button class="btn-mini" id="a-gen">${t('slugHint')}</button></div></div>
            <div class="art-field"><label>${t('description')}</label><textarea id="a-desc" rows="3">${esc(d.description || '')}</textarea></div>
            <div class="art-field"><label>${t('image')}</label><div class="image-row"><input id="a-image" data-media-input value="${esc(d.image || '')}" />${canUpload ? `<button class="btn-mini" id="a-cover-btn">${t('uploadCover')}</button><input type="file" id="a-cover-file" accept="image/*" style="display:none" />` : ''}</div></div>
          </div>
          <div class="card art-body-card">
            <div class="art-body-head">
              <div class="art-modes">
                <button class="chip ${ART_MODE === 'preview' ? 'active' : ''}" data-mode="preview">${t('preview')}</button>
                <button class="chip ${ART_MODE === 'source' ? 'active' : ''}" data-mode="source">${t('source')}</button>
              </div>
              ${canUpload ? `<span class="upload-info" id="art-upload-info"></span><button class="btn-mini" id="art-media-btn">${t('mediaPick')}</button><button class="btn-mini" id="art-img-btn">${t('insertImage')}</button><input type="file" id="art-images" multiple accept="image/*" style="display:none" />` : ''}
            </div>
            <textarea id="a-body" class="art-body-input" style="display:${ART_MODE === 'source' ? 'block' : 'none'}" spellcheck="false" placeholder="${t('bodyPlaceholder')}">${esc(ART_CURRENT.body)}</textarea>
            <div id="a-preview" class="art-preview" style="display:${ART_MODE === 'preview' ? 'block' : 'none'}"></div>
          </div>
        </div>
        <aside class="art-side">
          <div class="card art-fields">
            <div class="art-field"><label>${t('pubDate')}</label>
              <input type="datetime-local" id="a-pubdate" value="${esc(dateToLocalInput(d.pubDate || ''))}" />
              <label class="inline-check"><input type="checkbox" id="a-scheduled" ${isFutureDate(d.pubDate) ? 'checked' : ''} /> ${t('schedulePublish')}</label>
              <div class="field-hint" id="a-schedule-hint">${esc(t(isFutureDate(d.pubDate) ? 'scheduleOn' : 'scheduleOff'))}</div>
            </div>
            <div class="art-field"><label>${t('updatedDate')}</label><input id="a-updated" value="${esc(d.updatedDate || '')}" /></div>
            <div class="art-field">
              <label>${t('category')}</label>
              <div class="cat-picker" data-kind="primary">
                <input class="cat-search" id="a-category" autocomplete="off" placeholder="${t('selectCategory')}" value="${esc(d.category || '')}" />
                <div class="cat-menu"></div>
              </div>
            </div>
            <div class="art-field">
              <label>${t('categories')}</label>
              <div class="chips" id="extra-cat-chips"></div>
              <div class="cat-picker" data-kind="extra">
                <input class="cat-search" id="a-categories" autocomplete="off" placeholder="${t('searchCategory')}" value="" />
                <div class="cat-menu"></div>
              </div>
            </div>
            <div class="art-field">
              <label>${t('tags')}</label>
              <div class="chips" id="tag-chips"></div>
              <div class="cat-picker" data-kind="tag">
                <input class="cat-search" id="a-tags" autocomplete="off" placeholder="${t('searchCategory')}" value="" />
                <div class="cat-menu"></div>
              </div>
            </div>
            <div class="art-field"><label>${t('keywords')}</label><input id="a-keywords" value="${esc(arr(d.keywords))}" /></div>
            <div class="art-field"><label>${t('author')}</label>
              <select id="a-author">${(() => {
                const cur = String(d.author || '').trim();
                const opts = authorList.includes(cur) || !cur ? authorList : [...authorList, cur];
                return opts.map((n) => `<option value="${esc(n)}" ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('');
              })()}</select>
            </div>
            <div class="art-field"><label>${t('seoTitle')}</label><input id="a-seotitle" value="${esc(d.seoTitle || '')}" /></div>
            <div class="art-field"><label>${t('canonical')}</label><input id="a-canonical" value="${esc(d.canonical || '')}" />
              <div class="field-hint">${esc(t('canonicalHint'))}</div></div>
            <div class="art-checks">
              <label><input type="checkbox" id="a-sidebar" ${d.sidebar !== false ? 'checked' : ''} /> ${t('sidebar')}</label>
              <label><input type="checkbox" id="a-noindex" ${d.noindex === true ? 'checked' : ''} /> ${t('noindex')}</label>
              <label><input type="checkbox" id="a-draft" ${d.draft === true ? 'checked' : ''} /> ${t('draftFlag')}</label>
            </div>
          </div>
        </aside>
      </div>`;

    document.getElementById('art-back').addEventListener('click', () => { if (dirty && !confirm(t('unsaved') + '?')) return; dirty = false; drawList(); });

    // ---- 类目 / 标签点选（主类目单选、附加类目与标签多选，同一套控件） ----
    extraCats = Array.isArray(d.categories) ? d.categories.slice() : [];
    let selectedTags = Array.isArray(d.tags) ? d.tags.slice() : [];
    function renderChips() {
      const ec = document.getElementById('extra-cat-chips');
      const tc = document.getElementById('tag-chips');
      if (ec) ec.innerHTML = extraCats.map((name, i) => `<span class="chip-selected">${esc(name)}<button type="button" data-ec="${i}" title="${t('removeCategory')}">×</button></span>`).join('');
      if (tc) tc.innerHTML = selectedTags.map((name, i) => `<span class="chip-selected tag">${esc(name)}<button type="button" data-tg="${i}" title="${t('removeCategory')}">×</button></span>`).join('');
      ec?.querySelectorAll('[data-ec]').forEach((b) => b.addEventListener('click', () => { extraCats.splice(Number(b.dataset.ec), 1); dirty = true; renderChips(); }));
      tc?.querySelectorAll('[data-tg]').forEach((b) => b.addEventListener('click', () => { selectedTags.splice(Number(b.dataset.tg), 1); dirty = true; renderChips(); }));
    }
    renderChips();
    box.querySelectorAll('.cat-picker').forEach((picker) => {
      const kind = picker.dataset.kind;
      const input = picker.querySelector('.cat-search');
      const menu = picker.querySelector('.cat-menu');
      const pool = kind === 'tag' ? taxonomy.tags.map((x) => typeof x === 'string' ? x : x.name) : taxonomy.categories.map((x) => ({ name: x.name, label: (x.path || [x.name]).join(' › '), aliases: x.aliases || [] }));
      function drawMenu() {
        const q = input.value.trim().toLowerCase();
        let items = pool;
        if (q) {
          items = pool.filter((x) => {
            const name = typeof x === 'string' ? x : x.name;
            const label = typeof x === 'string' ? x : (x.label || x.name);
            const aliases = typeof x === 'string' ? [] : (x.aliases || []);
            return name.toLowerCase().includes(q) || label.toLowerCase().includes(q) || aliases.some((a) => a.toLowerCase().includes(q));
          });
        }
        items = items.slice(0, 40);
        menu.innerHTML = items.length
          ? items.map((x) => {
              const name = typeof x === 'string' ? x : x.name;
              const label = typeof x === 'string' ? x : (x.label || x.name);
              return `<div class="cat-item" data-name="${esc(name)}">${esc(label)}</div>`;
            }).join('')
          : `<div class="cat-item muted">${t('noCategoryMatch')}</div>`;
        menu.classList.add('open');
        menu.querySelectorAll('[data-name]').forEach((it) => it.addEventListener('mousedown', (e) => {
          e.preventDefault();
          pick(it.dataset.name);
        }));
      }
      function pick(name) {
        if (kind === 'primary') {
          input.value = name;
          menu.classList.remove('open');
        } else if (kind === 'extra') {
          if (!extraCats.includes(name)) extraCats.push(name);
          renderChips();
          input.value = '';
          menu.classList.remove('open');
        } else {
          if (!selectedTags.includes(name)) selectedTags.push(name);
          renderChips();
          input.value = '';
          menu.classList.remove('open');
        }
        dirty = true;
      }
      input.addEventListener('input', drawMenu);
      input.addEventListener('focus', drawMenu);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { menu.classList.remove('open'); return; }
        if (e.key === 'Enter') {
          e.preventDefault();
          const first = menu.querySelector('[data-name]');
          if (first) pick(first.dataset.name);
          else if (kind === 'tag' && input.value.trim()) { pick(input.value.trim()); }
        }
      });
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.cat-picker')) box.querySelectorAll('.cat-menu.open').forEach((m) => m.classList.remove('open'));
    });
    // 保存时从这里取多选值；collectMd 用闭包变量
    function getExtraCats() { return extraCats; }
    function getTags() { return selectedTags; }

    document.getElementById('a-gen').addEventListener('click', () => {
      document.getElementById('a-slug').value = artSlugFromTitle(document.getElementById('a-title').value);
    });
    document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
      ART_MODE = b.dataset.mode;
      box.querySelectorAll('.art-modes .chip').forEach((x) => x.classList.toggle('active', x === b));
      const source = document.getElementById('a-body');
      const preview = document.getElementById('a-preview');
      source.style.display = ART_MODE === 'source' ? 'block' : 'none';
      preview.style.display = ART_MODE === 'preview' ? 'block' : 'none';
      if (ART_MODE === 'preview') artRefreshPreview();
    }));
    document.getElementById('a-body').addEventListener('input', () => { if (ART_MODE === 'preview') artRefreshPreview(); });
    document.getElementById('art-draft').addEventListener('click', doSaveDraft);
    document.getElementById('art-history').addEventListener('click', () => {
      const slug = document.getElementById('a-slug').value.trim();
      openHistory({ type: 'articles', slug, currentText: collectMd(), onRestored: () => openEditor(slug) });
    });
    document.getElementById('art-publish').addEventListener('click', doPublish);
    const sched = document.getElementById('a-scheduled');
    sched.addEventListener('change', () => {
      const hint = document.getElementById('a-schedule-hint');
      if (sched.checked) {
        const v = document.getElementById('a-pubdate').value;
        if (!isFutureDate(v)) document.getElementById('a-pubdate').value = dateToLocalInput(artNowPlusDay());
        hint.textContent = t('scheduleOn');
      } else {
        hint.textContent = t('scheduleOff');
      }
    });
    artRefreshPreview();

    // -      artRefreshPreview();
      bindMediaPickers(box);
      const mediaBtn = document.getElementById('art-media-btn');
      if (mediaBtn) mediaBtn.addEventListener('click', () => openMediaPicker((url, name) => {
        artInsertText(`![${name}](${url})`);
        dirty = true;
      }));

      // ---- 图片上传 / 导入 MD ----

    /** 把解析出的 frontmatter 字段填进表单，body 换成解析出的正文 */
    function artApplyData(data, body) {
      const dd = ART_CURRENT.data;
      for (const k of ['title', 'description', 'pubDate', 'updatedDate', 'category', 'keywords', 'author', 'seoTitle', 'canonical', 'image']) {
        if (data[k] !== undefined) dd[k] = data[k];
      }
      if (Array.isArray(data.categories)) dd.categories = data.categories;
      if (Array.isArray(data.tags)) dd.tags = data.tags;
      if (data.keywords && typeof data.keywords === 'string') dd.keywords = data.keywords.split(',').map((x) => x.trim()).filter(Boolean);
      if (data.sidebar !== undefined) dd.sidebar = Boolean(data.sidebar);
      if (data.noindex !== undefined) dd.noindex = Boolean(data.noindex);
      if (data.draft !== undefined) dd.draft = Boolean(data.draft);
      if (body !== undefined) ART_CURRENT.body = body;
      dirty = true;
      drawEditor();
    }

    // 粘贴：图片直接上传；整篇含 frontmatter 的 md 自动拆到表单
    const bodyTa = document.getElementById('a-body');
    bodyTa.addEventListener('paste', (e) => {
      const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
      if (files.length && canUpload) {
        e.preventDefault();
        artQueueImages(files);
        return;
      }
      const text = e.clipboardData?.getData('text/plain') || '';
      if (!/^---\r?\n[\s\S]*?\r?\n---/.test(text.trimStart())) return;
      let p;
      try { p = artParse(text); } catch { return; }
      e.preventDefault();
      ART_MODE = String(p.body || '').trim() ? 'preview' : 'source';
      artApplyData(p.data, p.body);
    });
    bodyTa.addEventListener('drop', (e) => {
      if (!canUpload) return;
      const files = [...(e.dataTransfer?.files || [])].filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault();
      artQueueImages(files);
    });
    bodyTa.addEventListener('dragover', (e) => e.preventDefault());

    if (canUpload) {
      const imgInput = document.getElementById('art-images');
      document.getElementById('art-img-btn').addEventListener('click', () => imgInput.click());
      imgInput.addEventListener('change', () => { artQueueImages(imgInput.files); imgInput.value = ''; });
      const coverFile = document.getElementById('a-cover-file');
      document.getElementById('a-cover-btn').addEventListener('click', () => coverFile.click());
      coverFile.addEventListener('change', () => {
        const f = [...coverFile.files].find((x) => x.type.startsWith('image/'));
        coverFile.value = '';
        if (f) artUploadCover(f);
      });
    }

    document.getElementById('art-import-md').addEventListener('click', () => document.getElementById('art-import-file').click());
    document.getElementById('art-import-file').addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      let p;
      try { p = artParse(await f.text()); }
      catch (err) { alert(t('importMdFail') + err.message); return; }
      if (dirty && !confirm(t('importMdConfirm'))) return;
      ART_CURRENT.slug = f.name.replace(/\.(md|markdown|txt)$/i, '');
      ART_CURRENT.data = {};
      ART_CURRENT.body = '';
      ART_MODE = String(p.body || '').trim() ? 'preview' : 'source';
      artApplyData(p.data, p.body);
    });

    function artRefreshPreview() {
      const el = document.getElementById('a-preview');
      if (!el || ART_MODE !== 'preview') return;
      const md = document.getElementById('a-body').value.trim();
      el.innerHTML = md ? (window.renderMarkdown ? window.renderMarkdown(md) : '<pre>' + esc(md) + '</pre>') : `<div class="empty small">${esc(t('body'))}</div>`;
    }
    function collectMd(forceDraft) {
      const split = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);
      const data = {
        title: document.getElementById('a-title').value.trim(),
        description: document.getElementById('a-desc').value.trim(),
        pubDate: localInputToDate(document.getElementById('a-pubdate').value),
        category: document.getElementById('a-category').value.trim(),
        categories: getExtraCats(),
        tags: getTags(),
        keywords: split(document.getElementById('a-keywords').value),
        author: document.getElementById('a-author').value.trim(),
        sidebar: document.getElementById('a-sidebar').checked,
        noindex: document.getElementById('a-noindex').checked,
        draft: forceDraft === true ? true : (document.getElementById('a-scheduled')?.checked ? false : document.getElementById('a-draft').checked),
      };
      const updated = document.getElementById('a-updated').value.trim();
      if (updated) data.updatedDate = updated;
      const img = document.getElementById('a-image').value.trim();
      if (img) data.image = img;
      const seo = document.getElementById('a-seotitle').value.trim();
      if (seo) data.seoTitle = seo;
      const canonical = document.getElementById('a-canonical').value.trim();
      if (canonical) data.canonical = canonical;
      const body = document.getElementById('a-body').value;
      return artMakeMd(data, body);
    }
    /** 写草稿或本地文件，返回保存结果 */
    async function writeArticle(forceDraft, clearDraft = false) {
      const slug = document.getElementById('a-slug').value.trim();
      if (!slug) { setSaveState(t('slugRequired'), 'err'); return null; }
      const scheduled = document.getElementById('a-scheduled')?.checked === true;
      const md = collectMd(forceDraft);
      await artWaitUploads();
      setSaveState(t('saving'), '');
      // 存草稿 / 定时发布都明确写草稿 JSON，本地模式也不会提前写 md
      const r = await api('/api/admin/articles', {
        method: 'POST',
        body: JSON.stringify({ slug, md, sha: ART_CURRENT.draft?.publishedSha || '', asDraft: forceDraft === true || scheduled, clearDraft }),
      });
      ART_CURRENT.slug = slug;
      articles = (await api('/api/admin/articles')).articles;
      dirty = false;
      return r;
    }
    async function doSaveDraft() {
      try {
        await writeArticle(true);
        setSaveState(t('draftSaved'), 'ok');
        alert(t('draftSaved'));
      } catch (e) { setSaveState(e.message, 'err'); }
    }
    async function doPublish() {
      const slug = document.getElementById('a-slug').value.trim();
      if (!slug) { setSaveState(t('slugRequired'), 'err'); return; }
      const scheduled = document.getElementById('a-scheduled').checked;
      if (!scheduled && !confirm(t('publishConfirm', { slug }))) return;
      try {
        if (scheduled) {
          // 定时发布：pubDate 未来 + draft=false = 已预约，只存草稿等 publish-due
          await writeArticle(false);
          setSaveState(t('scheduledSaved'), 'ok');
          alert(t('scheduledSaved'));
          return;
        }
        if (isLocal) {
          await writeArticle(false, true);
          setSaveState(t('savedLocal'), 'ok');
          alert(t('savedLocal'));
          return;
        }
        await writeArticle(false);
        const r = await api('/api/admin/articles/publish', { method: 'POST', body: JSON.stringify({ slug, overwrite: Boolean(ART_CURRENT.draft?.publishedAt) }) });
        setSaveState(t('saved') + ' · ' + (r.url || slug), 'ok');
        alert(r.unchanged ? t('publishUnchanged') : t('published', { url: r.url }));
      } catch (e) { setSaveState(e.message, 'err'); alert(e.message); }
    }
  }

  drawList();
  // 列表已经在屏幕上，编辑器依赖后台预热，点「编辑」通常无需再等
  ensureEditorDeps();
}

// ---------------- 多 Tab 入口：联盟（联盟产品 / 联盟链接） ----------------

async function renderTabs(box, item) {
  const tabs = item.tabs || [];
  let tab = tabs[0]?.slug;
  async function draw() {
    box.innerHTML = `
      <div class="toolbar">
        ${tabs.map((x) => `<button class="chip ${x.slug === tab ? 'active' : ''}" data-type-tab="${esc(x.slug)}">${esc(pick(x, 'nameEn', 'name'))}</button>`).join('')}
      </div>
      <div id="type-body"></div>`;
    box.querySelectorAll('[data-type-tab]').forEach((b) => b.addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      tab = b.dataset.typeTab; dirty = false; draw();
    }));
    const sub = document.getElementById('type-body');
    const def = tabs.find((x) => x.slug === tab);
    if (!def || !def.api) { sub.innerHTML = `<div class="empty">${t('notConnected')}</div>`; return; }
    let data;
    try { data = await api(def.api); }
    catch (e) { sub.innerHTML = `<div class="hint error">${esc(e.message)}</div>`; return; }
    if (def.slug === 'deals') return renderDeals(sub, data);
    // 联盟类目/标签直接复用原「分类」的树形编辑器，只是数据源换成产品分类/标签（scope=affiliate）
    if (def.slug === 'categories' || def.slug === 'tags') return renderTaxonomy(sub, data, { tabs: [{ slug: def.slug }] }, def.api);
    if (def.slug === 'affiliate') return renderLinks(sub, data);
    if (def.slug === 'clicks') return renderD1Stats(sub, data, 'clicks');
    if (def.slug === 'products') return renderProducts(sub, data, def.fields);
    if (def.slug === 'tools') return renderTools(sub, data);
    sub.innerHTML = `<div class="empty">${t('notConnected')}</div>`;
  }
  await draw();
}

// ---------------- 内容类型（CPT）：类型定义 + 记录表 ----------------

async function renderContentTypes(box) {
  let types = [];
  let active = '';
  let isNew = false;
  let draft = null;
  let items = [];
  let recordFile = '';
  let typeDirty = false;
  let recordDirty = false;

  const blankDraft = () => ({ slug: '', name: '', nameEn: '', fields: [{ key: 'title', label: '标题', labelEn: 'Title', type: 'text' }] });
  const copyType = (x) => ({ slug: x.slug, name: x.name, nameEn: x.nameEn || '', fields: (x.fields || []).map((f) => ({ ...f })) });
  const savedType = () => types.find((x) => x.slug === active);
  function markDirty(which) {
    if (which === 'type') typeDirty = true; else recordDirty = true;
    dirty = true; setSaveState(t('unsaved'), 'warn');
  }
  function clearDirty() { typeDirty = false; recordDirty = false; dirty = false; }

  async function loadTypes(keep = '') {
    const data = await api('/api/admin/types');
    types = data.types || [];
    active = keep && types.some((x) => x.slug === keep) ? keep : (types[0]?.slug || '');
    isNew = !active;
    draft = active ? copyType(savedType()) : blankDraft();
    await loadRecords();
  }
  async function loadRecords() {
    if (!active) { items = []; recordFile = ''; return; }
    const data = await api(`/api/admin/type-data?type=${encodeURIComponent(active)}`);
    items = (data.items || []).map((x) => ({ ...x }));
    recordFile = data.file || '';
  }

  function cellInput(f, val, idx) {
    const v = val ?? '';
    if (f.type === 'checkbox') return `<input type="checkbox" data-r="${idx}" data-f="${esc(f.key)}" ${v ? 'checked' : ''} />`;
    if (f.type === 'textarea') return `<textarea data-r="${idx}" data-f="${esc(f.key)}" rows="2">${esc(v)}</textarea>`;
    const inputType = f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'url' ? 'url' : 'text';
    return `<input type="${inputType}" data-r="${idx}" data-f="${esc(f.key)}" value="${esc(v)}" class="wide" />`;
  }

  function draw() {
    const fieldTypes = ['text', 'textarea', 'number', 'checkbox', 'date', 'url'];
    const fields = savedType()?.fields || [];
    box.innerHTML = `
      <div class="toolbar">
        <span class="sub">${t('typeList')}</span>
        ${types.map((x) => `<button class="chip ${!isNew && x.slug === active ? 'active' : ''}" data-type-pick="${esc(x.slug)}">${esc(lang === 'en' ? (x.nameEn || x.name) : x.name)}</button>`).join('')}
        <button class="chip ${isNew ? 'active' : ''}" id="type-new">+ ${t('typeNew')}</button>
      </div>
      <div class="card" style="padding:16px;margin-bottom:16px">
        <div class="toolbar"><strong>${isNew ? t('typeNew') : t('typeSettings')}</strong>
          <span class="sub">${isNew ? t('typeNewHint') : t('typeSlug') + ': ' + esc(active)}</span></div>
        <div class="field-grid">
          <div class="field"><div class="field-label">${t('typeName')}</div>
            <input id="type-name" value="${esc(draft.name)}" /></div>
          <div class="field"><div class="field-label">${t('typeFieldEn')}</div>
            <input id="type-name-en" value="${esc(draft.nameEn)}" /></div>
          <div class="field"><div class="field-label">${t('typeSlug')}</div>
            <input id="type-slug" value="${esc(draft.slug)}" ${isNew ? '' : 'readonly'} title="${t('typeSlugHint')}" /></div>
        </div>
        <div class="toolbar" style="margin-top:14px"><strong>${t('typeFields')}</strong>
          <button class="btn-mini" id="type-field-add">+ ${t('typeAddField')}</button></div>
        <table class="data-table editable"><thead><tr><th>${t('typeFieldKey')}</th><th>${t('typeFieldLabel')}</th><th>${t('typeFieldEn')}</th><th>${t('typeFieldType')}</th><th>${t('actions')}</th></tr></thead><tbody>
          ${draft.fields.map((f, i) => `<tr data-fi="${i}">
            <td><input data-fk="key" value="${esc(f.key)}" /></td>
            <td><input data-fk="label" value="${esc(f.label)}" /></td>
            <td><input data-fk="labelEn" value="${esc(f.labelEn)}" /></td>
            <td><select data-fk="type">${fieldTypes.map((k) => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${t('field' + k[0].toUpperCase() + k.slice(1))}</option>`).join('')}</select></td>
            <td><button class="btn-mini danger" data-field-del="${i}">${t('delete')}</button></td>
          </tr>`).join('')}
        </tbody></table>
        <div class="toolbar" style="margin-top:14px">
          <button class="btn primary" id="type-save" ${typeDirty ? '' : 'disabled'}>${t('save')}</button>
          ${isNew ? '' : `<button class="btn-mini danger" id="type-delete">${t('typeDelete')}</button>`}
        </div>
      </div>
      ${isNew || !active ? `<div class="hint">${t('typeSelectHint')}</div>` : `
      <div class="toolbar"><strong>${t('typeRecords')}</strong>
        <button class="btn-mini" id="type-row-add">+ ${t('typeAddRow')}</button>
        <button class="btn primary" id="type-records-save" ${recordDirty ? '' : 'disabled'}>${t('typeSaveRecords')}</button>
        <span class="count">${items.length}</span>
        <span class="sub">${t('typeRecordsHint')} · ${t('typeDataFile')}: <code>${esc(recordFile)}</code></span>
      </div>
      ${items.length ? `<div class="card"><table class="data-table editable"><thead><tr>
        ${fields.map((f) => `<th>${esc(lang === 'en' ? (f.labelEn || f.label) : f.label)}</th>`).join('')}
        <th>${t('actions')}</th></tr></thead><tbody>
        ${items.map((r, idx) => `<tr data-ri="${idx}">
          ${fields.map((f) => `<td>${cellInput(f, r[f.key], idx)}</td>`).join('')}
          <td class="nowrap"><button class="btn-mini danger" data-row-del="${idx}">${t('delete')}</button></td>
        </tr>`).join('')}
      </tbody></table></div>` : `<div class="empty small">${t('typeNoRecords')}</div>`}`}`;
    bind();
  }

  function bind() {
    box.querySelectorAll('[data-type-pick]').forEach((b) => b.addEventListener('click', () => {
      const slug = b.dataset.typePick;
      if (!isNew && slug === active) return;
      if (dirty && !confirm(t('discardLeave'))) return;
      clearDirty(); active = slug; isNew = false; draft = copyType(savedType());
      loadRecords().then(() => { setSaveState(''); draw(); }).catch((e) => setSaveState(e.message, 'err'));
    }));
    document.getElementById('type-new').addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      clearDirty(); isNew = true; active = ''; draft = blankDraft(); items = []; recordFile = '';
      setSaveState(''); draw();
    });
    const bindText = (id, key) => {
      const input = document.getElementById(id);
      if (!input) return;
      input.addEventListener('input', () => {
        draft[key] = input.value; markDirty('type');
        const btn = document.getElementById('type-save'); if (btn) btn.disabled = false;
      });
    };
    bindText('type-name', 'name'); bindText('type-name-en', 'nameEn'); bindText('type-slug', 'slug');
    box.querySelectorAll('tr[data-fi] input[data-fk]').forEach((inp) => inp.addEventListener('input', () => {
      draft.fields[Number(inp.closest('tr').dataset.fi)][inp.dataset.fk] = inp.value;
      markDirty('type');
      const btn = document.getElementById('type-save'); if (btn) btn.disabled = false;
    }));
    box.querySelectorAll('tr[data-fi] select[data-fk]').forEach((sel) => sel.addEventListener('change', () => {
      draft.fields[Number(sel.closest('tr').dataset.fi)][sel.dataset.fk] = sel.value;
      markDirty('type');
      const btn = document.getElementById('type-save'); if (btn) btn.disabled = false;
    }));
    document.getElementById('type-field-add').addEventListener('click', () => {
      draft.fields.push({ key: '', label: '', labelEn: '', type: 'text' }); markDirty('type'); draw();
    });
    box.querySelectorAll('[data-field-del]').forEach((b) => b.addEventListener('click', () => {
      draft.fields.splice(Number(b.dataset.fieldDel), 1); markDirty('type'); draw();
    }));
    document.getElementById('type-save').addEventListener('click', saveType);
    const delType = document.getElementById('type-delete');
    if (delType) delType.addEventListener('click', deleteType);
    const rowAdd = document.getElementById('type-row-add');
    if (rowAdd) rowAdd.addEventListener('click', () => {
      const row = {};
      for (const f of (savedType()?.fields || [])) row[f.key] = f.type === 'checkbox' ? false : '';
      items.push(row); markDirty('records'); draw();
    });
    const recSave = document.getElementById('type-records-save');
    if (recSave) recSave.addEventListener('click', saveRecords);
    box.querySelectorAll('[data-ri] input, [data-ri] textarea').forEach((inp) => {
      const ev = inp.type === 'checkbox' ? 'change' : 'input';
      inp.addEventListener(ev, () => {
        const idx = Number(inp.closest('tr').dataset.ri);
        items[idx][inp.dataset.f] = inp.type === 'checkbox' ? inp.checked : inp.value;
        markDirty('records');
        const btn = document.getElementById('type-records-save'); if (btn) btn.disabled = false;
      });
    });
    box.querySelectorAll('[data-row-del]').forEach((b) => b.addEventListener('click', () => {
      items.splice(Number(b.dataset.rowDel), 1); markDirty('records'); draw();
    }));
  }

  async function saveType() {
    if (recordDirty && !confirm(t('discardLeave'))) return;
    setSaveState(t('saving'), '');
    try {
      const payload = { type: draft };
      if (!isNew) payload.slug = active;
      const res = await api('/api/admin/types', { method: isNew ? 'POST' : 'PUT', body: JSON.stringify(payload) });
      const slug = res.type?.slug || active;
      clearDirty();
      await loadTypes(slug);
      setSaveState(t('typeSaved'), 'ok'); draw();
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  async function deleteType() {
    if (!confirm(t('typeDeleteConfirm', { name: draft.name, count: items.length }))) return;
    setSaveState(t('saving'), '');
    try {
      await api('/api/admin/types', { method: 'DELETE', body: JSON.stringify({ slug: active, deleteData: true }) });
      clearDirty(); await loadTypes('');
      setSaveState(t('typeDeleted'), 'ok'); draw();
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  async function saveRecords() {
    setSaveState(t('saving'), '');
    try {
      await api('/api/admin/type-data', { method: 'PUT', body: JSON.stringify({ type: active, items }) });
      clearDirty(); await loadRecords();
      setSaveState(t('typeRecordSaved'), 'ok'); draw();
    } catch (e) { setSaveState(e.message, 'err'); }
  }

  await loadTypes();
  draw();
}

// ---------------- 优惠活动（deals.csv） ----------------

async function renderDeals(box, data) {
  let rows = (data.deals || []).map((d) => ({ ...d }));
  const readOnly = data.readOnly === true; // 品牌 JSON 由 CSV 生成，后台只读
  let query = '';
  let editing = null; // { row, isNew, index }

  function drawList() {
    const shown = query
      ? rows.filter((r) => (r.id + r.title + (r.campaign || '') + r.href).toLowerCase().includes(query.toLowerCase()))
      : rows;
    const info = paginate('deals', shown);
    box.innerHTML = `
      <div class="toolbar">
        <input class="search" id="deal-search" placeholder="${t('search')}" value="${esc(query)}" />
        <button class="btn-mini" id="deal-import">${t('import')}</button>
        <button class="btn-mini" id="deal-import-file">${t('importFile')}</button>
        <input type="file" id="deal-file" accept=".csv,.txt,.json" style="display:none" />
        ${readOnly ? '' : `
        <button class="btn-mini primary" id="deal-add">+ ${t('dealNew')}</button>
        <button class="btn primary" id="deal-save" ${dirty ? '' : 'disabled'}>${t('saveAll')}</button>`}
        <span class="count">${shown.length} / ${rows.length}</span>
      </div>
      <div class="hint">${readOnly ? t('dealsReadOnlyHint') : t('dealDateHint')} · ${t('dealImportHint')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('title')}</th><th>${t('dealCampaign')}</th><th>${t('dealCoupon')}</th>
        <th>${t('dealTime')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((r) => {
        const i = rows.indexOf(r);
        return `<tr data-idx="${i}">
          <td><a class="row-name" href="${esc(adminFrontHref(r.campaign ? `/deals?campaign=${encodeURIComponent(String(r.campaign).toLowerCase().replace(/[^a-z0-9]+/g, '-'))}` : '/deals'))}" target="_blank" rel="noopener" title="${esc(t('openFrontend'))}">${esc(r.title || '—')}</a><span class="row-sub">${esc(r.id)}</span></td>
          <td>${esc(r.campaign || '—')}</td>
          <td>${r.coupon ? `<code>${esc(r.coupon)}</code>` : '<span class="muted-dash">—</span>'}</td>
          <td class="nowrap sub">${esc(r.startDate || '')}${r.endDate ? ' → ' + esc(r.endDate) : ''}</td>
          <td class="nowrap">${readOnly ? '' : `<button class="btn-mini" data-edit="${i}">${t('edit')}</button>
            <button class="btn-mini danger" data-del="${i}">${t('delete')}</button>`}</td>
        </tr>`;
      }).join('')}</tbody></table></div>
      ${pagerHtml('deals', info, query ? t('filteredNote', { count: rows.length }) : '')}`;
    bindPager(box, 'deals', drawList);
    const search = document.getElementById('deal-search');
    search.addEventListener('input', () => {
      query = search.value;
      pageState.deals = 1;
      const pos = search.selectionStart;
      drawList();
      const s2 = document.getElementById('deal-search');
      s2.focus(); s2.setSelectionRange(pos, pos);
    });
    document.getElementById('deal-import').addEventListener('click', () => {
      const text = prompt(t('dealImportHint'));
      if (text) importText(text);
    });
    document.getElementById('deal-import-file').addEventListener('click', () => document.getElementById('deal-file').click());
    document.getElementById('deal-file').addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (f) importText(await f.text());
    });
    if (!readOnly) {
    document.getElementById('deal-add').addEventListener('click', () => {
      editing = { row: { id: '', title: '', content: '', campaign: '', coupon: '', href: '', startDate: '', endDate: '', image: '' }, isNew: true, index: -1 };
      drawEditor();
    });
    document.getElementById('deal-save').addEventListener('click', persist);
    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.edit);
      editing = { row: { ...rows[i] }, isNew: false, index: i };
      drawEditor();
    }));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      const i = Number(b.dataset.del);
      const r = rows[i];
      if (!confirm(`${t('delete')} ${r.title || r.id}?`)) return;
      const backup = rows.slice();
      rows.splice(i, 1);
      try {
        await api('/api/admin/deals', { method: 'PUT', body: JSON.stringify({ deals: rows }) });
        dirty = false; setSaveState(t('saved'), 'ok'); drawList();
      } catch (e) { rows = backup; setSaveState(e.message, 'err'); drawList(); }
    }));
    }
  }

  async function importText(text) {
    if (!text.trim()) return;
    try {
      const r = await api('/api/admin/deals/import', { method: 'POST', body: JSON.stringify({ text }) });
      rows = (await api('/api/admin/deals')).deals.map((d) => ({ ...d }));
      setSaveState(`${t('imported')} ${r.imported} · ${t('title')} ${r.total}`, 'ok');
      drawList();
    } catch (e) { setSaveState(e.message, 'err'); }
  }

  function drawEditor() {
    const r = editing.row;
    const f = (key, label, opts = {}) => `<div class="art-field ${opts.full ? 'full' : ''}"><label>${label}</label>
      ${opts.area
        ? `<textarea data-df="${key}" rows="${opts.rows || 4}">${esc(r[key] ?? '')}</textarea>`
        : `<input data-df="${key}" value="${esc(r[key] ?? '')}" ${opts.type ? `type="${opts.type}"` : ''} />`}
      ${opts.hint ? `<div class="field-hint">${opts.hint}</div>` : ''}</div>`;
    box.innerHTML = `
      <div class="detail-head">
        <button class="btn-mini" id="deal-back">← ${t('backList')}</button>
        ${editing.isNew ? '' : `<button class="btn-mini" id="deal-history">${t('history')}</button>`}
        <h2>${editing.isNew ? t('dealNew') : t('dealDetail')}</h2>
        <span class="badge">${esc(r.id || '')}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="deal-apply">${t('save')}</button>
      </div>
      <div class="card">
        <div class="section-title">${t('productMain')}</div>
        <div class="art-fields form-grid">
          ${f('title', t('title'))}
          ${f('id', t('dealId'))}
          ${f('campaign', t('dealCampaign'))}
          ${f('coupon', t('dealCoupon'))}
          ${f('href', t('url'))}
          ${f('image', t('dealImage'))}
          ${f('startDate', t('dealStart'))}
          ${f('endDate', t('dealEnd'), { hint: t('dealDateHint') })}
          ${f('content', t('content'), { area: true, full: true, rows: 6, hint: t('dealContentHint') })}
        </div>
        <div class="form-actions">
          <button class="btn primary" id="deal-apply2">${t('save')}</button>
          ${editing.isNew ? '' : `<button class="btn-mini danger" id="deal-del">${t('delete')}</button>`}
        </div>
      </div>`;
    box.querySelectorAll('[data-df]').forEach((inp) => inp.addEventListener('input', () => { r[inp.dataset.df] = inp.value; dirty = true; setSaveState(t('unsaved'), 'warn'); }));
    const dealImage = box.querySelector('[data-df="image"]');
    if (dealImage) { dealImage.dataset.mediaInput = '1'; bindMediaPickers(box); }
    box.querySelector('#deal-back').addEventListener('click', () => { if (dirty && !confirm(t('discardLeave'))) return; dirty = false; drawList(); });
    const hist = box.querySelector('#deal-history');
    if (hist) hist.addEventListener('click', () => {
      openHistory({ type: 'deals', slug: r.id, currentText: JSON.stringify(r, null, 2), onRestored: async () => {
        rows = (await api('/api/admin/deals')).deals.map((x) => ({ ...x })); editing = null; drawList();
      } });
    });
    const apply = async () => {
      if (!r.id.trim()) { setSaveState(t('idRequired', { name: r.title || '—' }), 'err'); return; }
      if (!r.title.trim()) { setSaveState(t('titleRequired', { id: r.id }), 'err'); return; }
      if (rows.some((x, i) => i !== editing.index && x.id === r.id)) { setSaveState(t('idDup', { id: r.id }), 'err'); return; }
      const backup = rows.slice();
      if (editing.isNew) rows.push({ ...r }); else rows[editing.index] = { ...r };
      try {
        setSaveState(t('saving'), '');
        await api('/api/admin/deals', { method: 'PUT', body: JSON.stringify({ deals: rows }) });
        dirty = false; setSaveState(t('saved'), 'ok'); drawList();
      } catch (e) { rows = backup; setSaveState(e.message, 'err'); }
    };
    box.querySelector('#deal-apply').addEventListener('click', apply);
    box.querySelector('#deal-apply2').addEventListener('click', apply);
    const del = box.querySelector('#deal-del');
    if (del) del.addEventListener('click', async () => {
      if (!confirm(`${t('delete')} ${r.title || r.id}?`)) return;
      const backup = rows.slice();
      rows.splice(editing.index, 1);
      try {
        await api('/api/admin/deals', { method: 'PUT', body: JSON.stringify({ deals: rows }) });
        dirty = false; setSaveState(t('saved'), 'ok'); drawList();
      } catch (e) { rows = backup; setSaveState(e.message, 'err'); }
    });
  }

  async function persist() {
    for (const r of rows) {
      if (!String(r.id || '').trim()) { setSaveState(t('idRequired', { name: r.title || '—' }), 'err'); return; }
      if (!String(r.title || '').trim()) { setSaveState(t('titleRequired', { id: r.id }), 'err'); return; }
    }
    try {
      setSaveState(t('saving'), '');
      const res = await api('/api/admin/deals', { method: 'PUT', body: JSON.stringify({ deals: rows }) });
      dirty = false;
      setSaveState(t('saved') + ' · ' + res.count, 'ok');
      drawList();
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  drawList();
}

// ---------------- 工具目录（tools.ts） ----------------

async function renderTools(box, data) {
  // GET 返回全量；本页只编辑 tools，保存时带上未动的 categoryTree/featuredSlugs
  const rest = { categoryTree: data.categoryTree, featuredSlugs: data.featuredSlugs };
  const migrate = (t0) => {
    const type = t0.hrefType || 'official';
    return {
      ...t0,
      officialUrl: t0.officialUrl ?? (type === 'official' ? (t0.href || '') : ''),
      affiliateUrl: t0.affiliateUrl ?? (type === 'affiliate' ? (t0.href || '') : (t0.affiliateSlug ? `/goto/${t0.affiliateSlug}/` : '')),
      reviewUrl: t0.reviewUrl ?? (type === 'review' ? (t0.href || '') : ''),
      linkType: t0.linkType || type,
      hrefType: type,
    };
  };
  let rows = data.tools.map(migrate);
  let query = '';
  let editing = null;   // 当前编辑的行副本
  let editOrig = null;  // slug 原名（改 slug 要删旧记录）
  let editIndex = -1;   // 在 rows 里的位置；新建为 -1

  function drawList() {
    const shown = query
      ? rows.filter((r) => (r.slug + r.name + r.tagline + (r.categories || []).join(',')).toLowerCase().includes(query.toLowerCase()))
      : rows;
    const info = paginate('tools', shown);
    box.innerHTML = `
      <div class="toolbar">
        <input class="search" id="tool-search" placeholder="${t('search')}" value="${esc(query)}" />
        <button class="btn-mini primary" id="tool-add">+ ${t('add')}</button>
        <button class="btn primary" id="tool-save" ${dirty ? '' : 'disabled'}>${t('saveAll')}</button>
        <span class="count">${shown.length} / ${rows.length}</span>
      </div>
      <div class="hint">${t('toolCatsHint')} · ${t('toolSaved')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('toolName')}</th><th>slug</th><th>${t('toolTagline')}</th><th>${t('toolCats')}</th><th>${t('toolActive')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((r) => {
        const i = rows.indexOf(r);
        return `<tr data-i="${i}">
          <td><span class="row-name">${esc(r.name)}</span></td>
          <td><code>${esc(r.slug)}</code></td><td class="sub">${esc(r.tagline || '')}</td>
          <td>${esc((r.categories || []).join(', '))}</td>
          <td class="sub">${esc(t(r.linkType === 'review' ? 'toolReviewShort' : r.linkType === 'affiliate' ? 'toolAffiliateShort' : 'toolOfficialShort'))}
            <div class="row-sub">${esc(r[r.linkType === 'review' ? 'reviewUrl' : r.linkType === 'affiliate' ? 'affiliateUrl' : 'officialUrl'] || '—')}</div></td>
          <td class="nowrap"><button class="btn-mini" data-edit="${i}">${t('edit')}</button>
            <button class="btn-mini danger" data-del="${i}">${t('delete')}</button></td>
        </tr>`;
      }).join('')}</tbody></table></div>
      ${pagerHtml('tools', info, query ? t('filteredNote', { count: rows.length }) : '')}`;
    bindPager(box, 'tools', drawList);
    const search = box.querySelector('#tool-search');
    search.addEventListener('input', () => {
      query = search.value; pageState.tools = 1; const pos = search.selectionStart;
      drawList();
      const s2 = box.querySelector('#tool-search'); s2.focus(); s2.setSelectionRange(pos, pos);
    });
    box.querySelector('#tool-add').addEventListener('click', () => {
      editing = migrate({ slug: '', name: '', tagline: '', startPrice: '', freeTier: '', categories: [], icon: '', href: '', hrefType: 'official' });
      editOrig = null; editIndex = -1; drawEditor();
    });
    box.querySelector('#tool-save').addEventListener('click', save);
    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      editIndex = Number(b.dataset.edit);
      editing = { ...rows[editIndex] }; editOrig = editing.slug; drawEditor();
    }));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      rows.splice(Number(b.dataset.del), 1); markDirty(); drawList();
    }));
  }

  function drawEditor() {
    const r = editing;
    const f = (key, label, opts = {}) => `<div class="art-field ${opts.full ? 'full' : ''}"><label>${label}</label>
      <input data-tf="${key}" value="${esc(r[key] ?? '')}" />
      ${opts.hint ? `<div class="field-hint">${opts.hint}</div>` : ''}</div>`;
    const linkRow = (key, label, hint, ph = '') => `<div class="art-field"><label>${label}</label>
      <input data-tf="${key}" value="${esc(r[key] ?? '')}" placeholder="${esc(ph)}" />
      ${hint ? `<div class="field-hint">${hint}</div>` : ''}</div>`;
    box.innerHTML = `
      <div class="detail-head">
        <button class="btn-mini" id="tool-back">← ${t('backList')}</button>
        <h2>${editOrig ? t('edit') : t('add')}</h2>
        <span class="badge">${esc(editOrig || t('add'))}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="tool-apply">${editOrig ? t('save') : t('add')}</button>
      </div>
      <div class="art-grid">
        <div class="art-main">
          <div class="card">
            <div class="section-title">${t('toolName')}</div>
            <div class="art-fields form-grid">
              ${f('name', t('toolName'))}
              ${f('slug', t('linkSlug'))}
              ${f('tagline', t('toolTagline'), { full: true })}
              ${f('categories', t('toolCats'), { hint: t('toolCatsHint') })}
              ${f('icon', t('toolIcon'))}
              ${f('startPrice', t('toolPrice'))}
              ${f('freeTier', t('toolFree'))}
            </div>
          </div>
          <div class="card" style="margin-top:16px">
            <div class="section-title">${t('toolLinks')}<span class="sub">${t('toolLinkHint')}</span></div>
            <div class="art-fields">
              ${linkRow('officialUrl', t('toolOfficial'), '', 'https://example.com')}
              ${linkRow('affiliateUrl', t('toolAffiliateUrl'), t('toolAffiliateUrlHint'), t('toolAffiliatePh'))}
              ${linkRow('reviewUrl', t('toolReviewUrl'), t('toolReviewHint'), '/wordpress-com-review/')}
            </div>
          </div>
        </div>
        <aside class="art-side">
          <div class="card">
            <div class="section-title">${t('toolActive')}</div>
            <div class="art-fields">
              <div class="type-choice">
                ${[['official', 'toolOfficialShort'], ['affiliate', 'toolAffiliateShort'], ['review', 'toolReviewShort']].map(([v, k]) =>
                  `<label class="${r.linkType === v ? 'on' : ''}"><input type="radio" name="tool-link-type" value="${v}" ${r.linkType === v ? 'checked' : ''} />${t(k)}</label>`).join('')}
              </div>
              <div class="field-hint">${t('toolActiveHint')}</div>
            </div>
            <div class="form-actions">
              <button class="btn primary" id="tool-apply2">${editOrig ? t('save') : t('add')}</button>
            </div>
          </div>
        </aside>
      </div>`;
    box.querySelector('#tool-back').addEventListener('click', () => { if (dirty && !confirm(t('discardLeave'))) return; dirty = false; editing = null; drawList(); });
    box.querySelectorAll('[data-tf]').forEach((inp) => inp.addEventListener('input', () => {
      r[inp.dataset.tf] = inp.value; dirty = true; setSaveState(t('unsaved'), 'warn');
    }));
    box.querySelectorAll('input[name="tool-link-type"]').forEach((inp) => inp.addEventListener('change', () => {
      r.linkType = inp.value; dirty = true;
      box.querySelectorAll('.type-choice label').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
      setSaveState(t('unsaved'), 'warn');
    }));
    const apply = () => {
      const data = {};
      box.querySelectorAll('[data-tf]').forEach((inp) => {
        const k = inp.dataset.tf;
        data[k] = k === 'categories' ? inp.value.split(',').map((x) => x.trim()).filter(Boolean) : inp.value;
      });
      data.linkType = r.linkType;
      if (!data.slug.trim()) { setSaveState(t('toolSlugRequired', { name: data.name }), 'err'); return; }
      if (!data.name.trim()) { setSaveState(t('toolNameRequired', { slug: data.slug }), 'err'); return; }
      if (rows.some((x, i) => i !== editIndex && x.slug === data.slug)) { setSaveState(t('linkSlugDup', { slug: data.slug }), 'err'); return; }
      const type = data.linkType;
      const active = data[type === 'review' ? 'reviewUrl' : type === 'affiliate' ? 'affiliateUrl' : 'officialUrl'];
      if (!String(active || '').trim()) {
        setSaveState(t('toolLinkEmpty', { type: t(type === 'review' ? 'toolReviewShort' : type === 'affiliate' ? 'toolAffiliateShort' : 'toolOfficialShort') }), 'err');
        return;
      }
      Object.assign(editing, data);
      editing.href = String(active).trim();
      editing.hrefType = type;
      const goto = String(data.affiliateUrl || '').trim().match(/^\/goto\/([^/]+)\/?$/);
      if (goto) editing.affiliateSlug = goto[1];
      else delete editing.affiliateSlug;
      for (const k of ['officialUrl', 'affiliateUrl', 'reviewUrl']) if (!String(editing[k] || '').trim()) delete editing[k];
      if (editIndex >= 0) rows[editIndex] = editing; else rows.push(editing);
      editing = null; markDirty(); drawList();
    };
    box.querySelector('#tool-apply').addEventListener('click', apply);
    box.querySelector('#tool-apply2').addEventListener('click', apply);
  }

  function markDirty() { dirty = true; setSaveState(t('unsaved'), 'warn'); }
  async function save() {
    for (const r of rows) {
      if (!r.slug.trim()) { setSaveState(t('toolSlugRequired', { name: r.name || '—' }), 'err'); return; }
      if (!r.name.trim()) { setSaveState(t('toolNameRequired', { slug: r.slug }), 'err'); return; }
    }
    try {
      setSaveState(t('saving'), '');
      const cleaned = rows.map((r) => {
        const c = { ...r };
        for (const k of ['officialUrl', 'affiliateUrl', 'reviewUrl']) if (!String(c[k] || '').trim()) delete c[k];
        return c;
      });
      const res = await api('/api/admin/tools', { method: 'PUT', body: JSON.stringify({ ...rest, tools: cleaned }) });
      dirty = false;
      setSaveState(t('saved') + ' · ' + res.tools, 'ok');
      const btn = box.querySelector('#tool-save'); if (btn) btn.disabled = true;
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  drawList();
}

// ---------------- 页面（src/content/pages/*.md） ----------------

function pageMakeMd(data, body) {
  const order = ['title', 'description', 'seoTitle', 'lead', 'template', 'crumb', 'path', 'component', 'image'];
  const keys = [...order.filter((k) => k in data), ...Object.keys(data).filter((k) => !order.includes(k) && k !== 'draft')];
  const lines = [];
  for (const key of keys) {
    const v = data[key];
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
    lines.push(`${key}: ${JSON.stringify(v)}`);
  }
  return `---\n${lines.join('\n')}\n---\n\n${String(body || '').replace(/^\n+/, '').replace(/\s*$/, '')}\n`;
}

async function renderPages(box, data) {
  let pages = data.pages || [];
  const templatePages = Array.isArray(data.templatePages) ? data.templatePages : [];
  let blockPages = Array.isArray(data.blockPages) ? data.blockPages.map((p) => ({ ...p })) : [];
  let query = '';
  let current = null;
  let mode = 'preview';
  const siteBase = currentProjectInfo?.siteUrl || location.origin;
  const frontHref = (path) => {
    try { return new URL(path || '/', siteBase).href; } catch { return path || '/'; }
  };
  const tplTitle = (p) => (lang === 'en' ? (p.titleEn || p.title) : p.title);
  const hit = (text, q) => !q || String(text).toLowerCase().includes(q.toLowerCase());
  /** md 页前台地址：frontmatter.path 可覆盖文件名（与 [slug].astro 的规则一致） */
  const pagePath = (p) => String(p.path || `/${p.slug}/`);

  function drawList() {
    const shown = query ? pages.filter((p) => hit(`${p.slug} ${p.title} ${p.template || ''}`, query)) : pages;
    const tplShown = templatePages.filter((p) => hit(`${p.title} ${p.titleEn || ''} ${p.path}`, query));
    const blockShown = blockPages.filter((p) => hit(`${p.title} ${p.id} ${p.path}`, query));
    const info = paginate('pages', shown);
    box.innerHTML = `
      <div class="toolbar">
        <input class="search" id="page-search" placeholder="${t('filterTitleSlug')}" value="${esc(query)}" />
        <button class="btn-mini primary" id="page-new">+ ${t('newPage')}</button>
        <span class="count">${shown.length + tplShown.length + blockShown.length} / ${pages.length + templatePages.length + blockPages.length}</span>
      </div>
      <div class="card"><table class="data-table"><thead><tr>
        <th class="col-title">${t('articleTitle')}</th><th>slug</th><th>${t('pageTemplate')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((p) => `<tr data-slug="${esc(p.slug)}">
        <td class="col-title"><a class="row-name" href="${esc(frontHref(pagePath(p)))}" target="_blank" rel="noopener" title="${esc(t('openFrontend'))}">${esc(p.title)}</a><span class="badge">${t('mdPageBadge')}</span>${p.component ? `<span class="badge">${t('componentPage')}</span>` : ''}${p.path ? `<span class="row-sub"><code>${esc(p.path)}</code></span>` : ''}</td>
        <td><code>${esc(p.slug)}</code></td><td>${esc(p.template || '—')}</td>
        <td class="nowrap actions"><button class="btn-mini" data-act="edit">${t('edit')}</button><button class="btn-mini danger" data-act="del">${t('delete')}</button></td>
      </tr>`).join('')}</tbody>
      ${blockShown.length ? `<tbody>${blockShown.map((p) => `<tr data-block="${esc(p.id)}">
        <td class="col-title"><a class="row-name" href="${esc(frontHref(p.path))}" target="_blank" rel="noopener" title="${esc(t('openFrontend'))}">${esc(p.title)}</a><span class="badge">${esc(t('blockPageBadge'))}</span>${p.error ? `<span class="badge">${esc(p.error)}</span>` : ''}</td>
        <td><code>${esc(p.id)}</code></td><td>${esc(p.path || '—')}</td>
        <td class="nowrap actions"><button class="btn-mini" data-block-act="edit" ${p.error ? 'disabled' : ''}>${t('edit')}</button></td>
      </tr>`).join('')}</tbody>` : ''}
      ${tplShown.length ? `<tbody>${tplShown.map((p) => `<tr data-tpl="${esc(p.id)}">
        <td class="col-title"><a class="row-name" href="${esc(frontHref(p.path))}" target="_blank" rel="noopener" title="${esc(t('openFrontend'))}">${esc(tplTitle(p))}</a><span class="badge">${t('tplPageBadge')}</span></td>
        <td><code>${esc(p.path)}</code></td>
        <td>${t('templatePage')}</td>
        <td class="nowrap actions"><button class="btn-mini" data-tpl-act="edit">${t('edit')}</button></td>
      </tr>`).join('')}</tbody>` : ''}
      </table></div>
      ${pagerHtml('pages', info, query ? t('filteredNote', { count: pages.length }) : '')}
      ${templatePages.length ? `<p class="hint">${t('tplPagesHint')}</p>` : ''}`;
    bindPager(box, 'pages', drawList);
    const search = document.getElementById('page-search');
    search.addEventListener('input', () => {
      query = search.value; pageState.pages = 1; const pos = search.selectionStart;
      drawList();
      const s2 = document.getElementById('page-search'); s2.focus(); s2.setSelectionRange(pos, pos);
    });
    document.getElementById('page-new').addEventListener('click', () => openEditor(null));
    box.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
      const slug = b.closest('tr').dataset.slug;
      if (b.dataset.act === 'edit') return openEditor(slug);
      if (!confirm(`${t('delete')} ${slug}?`)) return;
      try {
        await api('/api/admin/pages', { method: 'DELETE', body: JSON.stringify({ slug }) });
        pages = pages.filter((p) => p.slug !== slug); setSaveState(t('saved'), 'ok'); drawList();
      } catch (e) { setSaveState(e.message, 'err'); }
    }));
    box.querySelectorAll('[data-tpl-act]').forEach((b) => b.addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      dirty = false;
      openTemplateEditor(b.closest('tr').dataset.tpl);
    }));
    box.querySelectorAll('[data-block-act]').forEach((b) => b.addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      dirty = false;
      openBlockEditor(b.closest('tr').dataset.block);
    }));
  }

  function openBlockEditor(id) {
    const page = blockPages.find((x) => x.id === id);
    if (!page) return;
    const values = JSON.parse(JSON.stringify(page.values || {}));
    const fields = Array.isArray(page.fields) ? page.fields : [];
    const blockOpenRows = new Set();

    function drawFields() {
      const scalar = fields.filter((f) => f.type !== 'list');
      const lists = fields.filter((f) => f.type === 'list');
      const host = box.querySelector('#blockpage-fields');
      host.innerHTML = (scalar.length
        ? `<div class="card art-fields">${scalar.map((f) => fieldHtml(f, values, '', values)).join('')}</div>` : '')
        + lists.map((f) => fieldHtml(f, values, '', values)).join('');
      bindMediaPickers(box);

      // 标量 / 数组字段：按完整路径写回（lines 字段在 fieldHtml 里已标 data-lines）
      host.querySelectorAll('[data-f]').forEach((inp) => {
        const ev = inp.tagName === 'SELECT' ? 'change' : 'input';
        inp.addEventListener(ev, () => {
          let v = inp.value;
          if (inp.dataset.lines === '1') v = v.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
          // 布尔 select：值域只有 true/false 的字段存回布尔，保持前台 truthy 判断正确
          if (inp.tagName === 'SELECT' && (v === 'true' || v === 'false')) {
            const def = findField(fields, inp.dataset.f);
            const optVals = (def?.options || []).map((o) => String(o.value));
            if (optVals.includes('true') && optVals.includes('false')) v = v === 'true';
          }
          pathSet(values, inp.dataset.f, v);
          dirty = true; setSaveState(t('unsaved'), 'warn');
        });
      });
      // 列表增删 / 排序：路径为完整点路径（支持嵌套 list）
      host.querySelectorAll('details.tpl-list-row').forEach((d) => {
        d.addEventListener('toggle', () => {
          if (d.open) blockOpenRows.add(d.dataset.listRow); else blockOpenRows.delete(d.dataset.listRow);
        });
      });
      const stop = (b) => b.addEventListener('click', (e) => e.stopPropagation());
      host.querySelectorAll('[data-list-add]').forEach((b) => b.addEventListener('click', () => {
        const f = findField(fields, b.dataset.listAdd);
        const row = {};
        for (const sub of f?.fields || []) row[sub.key] = sub.type === 'list' ? [] : '';
        const list = Array.isArray(pathGet(values, b.dataset.listAdd)) ? pathGet(values, b.dataset.listAdd) : [];
        list.push(row);
        pathSet(values, b.dataset.listAdd, list);
        blockOpenRows.add(`${b.dataset.listAdd}:${list.length - 1}`);
        dirty = true; setSaveState(t('unsaved'), 'warn'); drawFields();
      }));
      host.querySelectorAll('[data-list-del]').forEach((b) => {
        stop(b);
        b.addEventListener('click', () => {
          if (!confirm(t('tplDeleteRow'))) return;
          const list = pathGet(values, b.dataset.listDel);
          if (!Array.isArray(list)) return;
          const i = Number(b.dataset.i);
          list.splice(i, 1);
          blockOpenRows.delete(`${b.dataset.listDel}:${i}`);
          dirty = true; setSaveState(t('unsaved'), 'warn'); drawFields();
        });
      });
      host.querySelectorAll('[data-list-move]').forEach((b) => {
        stop(b);
        b.addEventListener('click', () => {
          const list = pathGet(values, b.dataset.listMove);
          if (!Array.isArray(list)) return;
          const i = Number(b.dataset.i), j = i + Number(b.dataset.dir);
          if (j < 0 || j >= list.length) return;
          [list[i], list[j]] = [list[j], list[i]];
          dirty = true; setSaveState(t('unsaved'), 'warn'); drawFields();
        });
      });
      host.querySelectorAll('[data-list-toggle]').forEach((b) => b.addEventListener('click', () => {
        const list = pathGet(values, b.dataset.listToggle);
        if (!Array.isArray(list)) return;
        const expand = b.dataset.open === '1';
        list.forEach((_, i) => { if (expand) blockOpenRows.add(`${b.dataset.listToggle}:${i}`); else blockOpenRows.delete(`${b.dataset.listToggle}:${i}`); });
        drawFields();
      }));
    }
    // 按完整点路径找字段定义（fieldHtml 传进来的 path 会带索引，如 sections.0.images）
    function findField(defs, path) {
      const parts = String(path).split('.');
      let cur = defs, found = null;
      for (const p of parts) {
        found = (cur || []).find((x) => x.key === p);
        if (!found) return null;
        cur = (found.type === 'list' || found.type === 'object') ? found.fields : null;
      }
      return found;
    }
    function pathGet(obj, path) {
      return String(path).split('.').reduce((cur, k) => (cur == null ? undefined : cur[k]), obj);
    }
    function pathSet(obj, path, val) {
      const parts = String(path).split('.');
      let cur = obj;
      for (let i = 0; i < parts.length - 1; i++) {
        if (cur[parts[i]] == null) cur[parts[i]] = {};
        cur = cur[parts[i]];
      }
      cur[parts[parts.length - 1]] = val;
    }
    box.innerHTML = `
      <div class="detail-head">
        <button class="btn-mini" id="blockpage-back">← ${t('backList')}</button>
        <h2>${esc(page.title)}</h2><span class="badge">${esc(page.path)}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="blockpage-save">${t('save')}</button>
      </div>
      <div class="hint">${esc(t('blockPageHint'))} <code>${esc(page.file)}</code></div>
      <div id="blockpage-fields"></div>`;
    drawFields();
    box.querySelector('#blockpage-back').addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      dirty = false; drawList();
    });
    box.querySelector('#blockpage-save').addEventListener('click', async () => {
      try {
        setSaveState(t('saving'), '');
        await api('/api/admin/pages/block', { method: 'PUT', body: JSON.stringify({ id, values }) });
        const fresh = await api('/api/admin/pages');
        blockPages = (fresh.blockPages || []).map((p) => ({ ...p }));
        dirty = false; setSaveState(t('saved'), 'ok'); drawList();
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }

  async function openEditor(slug) {
    let md = '';
    if (slug) {
      try { md = (await api('/api/admin/pages?slug=' + encodeURIComponent(slug))).md; }
      catch (e) { setSaveState(e.message, 'err'); return; }
    } else {
      md = pageMakeMd({ title: '', description: '', template: 'standard', crumb: '', lead: '', path: '', component: '' }, '');
    }
    let parsed;
    try { parsed = artParse(md); }
    catch (e) { setSaveState(e.message, 'err'); return; }
    current = { slug: slug || '', source: slug ? 'repo' : 'none', data: parsed.data, body: parsed.body };
    mode = parsed.body.trim() || parsed.data.component ? 'preview' : 'source';
    drawEditor();
  }

  function drawEditor() {
    const d = current.data;
    const isComponent = Boolean(d.component);
    const fields = [
      ['title', t('articleTitle')], ['slug', t('articleSlug')], ['description', t('description')],
      ['seoTitle', t('seoTitle')], ['lead', t('pageLead')], ['template', t('pageTemplate')], ['crumb', t('pageCrumb')],
      ['path', t('pagePath')], ['component', t('pageComponent')], ['image', t('image')],
    ];
    // 组件页（正文由前台组件渲染）只留页头文案，不再放一个空的 Markdown 编辑器
    const mainKeys = isComponent ? ['title', 'description', 'lead', 'crumb'] : ['title'];
    const mainFields = fields.filter(([key]) => mainKeys.includes(key));
    const sideFields = fields.filter(([key]) => !mainKeys.includes(key));
    const fieldInput = ([key, label], opts = {}) => {
      const value = key === 'slug' ? current.slug : (d[key] || '');
      const control = opts.area
        ? `<textarea rows="2" data-page="${key}">${esc(value)}</textarea>`
        : `<input data-page="${key}" ${key === 'image' ? 'data-media-input' : ''} ${opts.readonly ? 'readonly' : ''} value="${esc(value)}" />`;
      return `<div class="art-field"><label>${esc(label)}</label>${control}</div>`;
    };
    const front = frontHref(pagePath({ slug: current.slug, path: d.path }));
    box.innerHTML = `
      <div class="art-head">
        <button class="btn-mini" id="page-back">← ${t('backList')}</button>
        <button class="btn-mini" id="page-history">${t('history')}</button>
        <span class="badge">${esc(current.slug || t('newPage'))}</span>
        <span class="spacer"></span>
        ${current.slug ? `<a class="btn-mini" href="${esc(front)}" target="_blank" rel="noopener">${t('viewFrontend')} ↗</a>` : ''}
        <button class="btn primary" id="page-save">${t('save')}</button>
      </div>
      <div class="art-grid">
        <div class="art-main">
          ${isComponent ? `<div class="hint">${t('componentPageHint')} <code>${esc(d.component)}</code>${d.component === 'tools-directory' ? ` · <a class="row-link" href="#content-tools">${t('manageTools')}</a>` : ''}</div>` : ''}
          <div class="card art-fields">${mainFields.map((f) => fieldInput(f, { area: ['description', 'lead'].includes(f[0]) })).join('')}</div>
          ${isComponent ? '' : `<div class="art-body-card">
            <div class="art-body-head">
              <div class="art-modes">
                <button class="chip ${mode === 'preview' ? 'active' : ''}" data-mode="preview">${t('preview')}</button>
                <button class="chip ${mode === 'source' ? 'active' : ''}" data-mode="source">${t('source')}</button>
              </div>
            </div>
            <div id="page-body-box"></div>
          </div>`}
        </div>
        <aside class="art-side">
          <div class="card art-fields">${sideFields.map((f) => fieldInput(f, { readonly: f[0] === 'component' && Boolean(current.slug) })).join('')}</div>
        </aside>
      </div>`;
    function drawBody() {
      const el = document.getElementById('page-body-box');
      if (!el) return; // 组件页没有正文编辑器
      if (mode === 'source') el.innerHTML = `<textarea id="page-body" class="art-body-input" rows="22" placeholder="${t('pageBodyPlaceholder')}">${esc(current.body)}</textarea>`;
      else el.innerHTML = `<div class="card art-preview">${current.body.trim() ? renderMarkdown(current.body) : `<div class="empty small">${current.data.component ? t('componentPage') : t('body')}</div>`}</div>`;
      const ta = document.getElementById('page-body');
      if (ta) ta.addEventListener('input', () => { dirty = true; setSaveState(t('unsaved'), 'warn'); });
    }
    drawBody();
    box.querySelectorAll('[data-page]').forEach((inp) => inp.addEventListener('input', () => {
      dirty = true; setSaveState(t('unsaved'), 'warn');
    }));
    bindMediaPickers(box);
    box.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
      if (mode === 'source') current.body = document.getElementById('page-body').value;
      mode = b.dataset.mode;
      box.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('active', x.dataset.mode === mode));
      drawBody();
    }));
    document.getElementById('page-back').addEventListener('click', () => { if (dirty && !confirm(t('discardLeave'))) return; dirty = false; drawList(); });
    document.getElementById('page-history').addEventListener('click', () => {
      const slug = current.slug;
      openHistory({ type: 'pages', slug, currentText: pageMakeMd(current.data, current.body), onRestored: () => openEditor(slug) });
    });
    document.getElementById('page-save').addEventListener('click', async () => {
      const vals = {};
      box.querySelectorAll('[data-page]').forEach((inp) => { vals[inp.dataset.page] = inp.value; });
      const slug = String(vals.slug || '').trim();
      if (!slug) { setSaveState(t('slugRequired'), 'err'); return; }
      const dataOut = { ...current.data };
      for (const [key] of fields) if (key !== 'slug') dataOut[key] = vals[key];
      const bodyEl = document.getElementById('page-body');
      const body = bodyEl ? bodyEl.value : current.body;
      try {
        setSaveState(t('saving'), '');
        const res = await api('/api/admin/pages', { method: 'POST', body: JSON.stringify({ slug, md: pageMakeMd(dataOut, body) }) });
        current.slug = res.slug; current.body = body; dirty = false;
        const idx = pages.findIndex((p) => p.slug === slug);
        const row = { slug, title: dataOut.title || slug, template: dataOut.template || '' };
        if (idx >= 0) pages[idx] = row; else pages.push(row);
        setSaveState(t('pageSaved'), 'ok');
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }

  // ---------------- 模板页（版式在 Astro 模板里，只编辑文案字段） ----------------

  /** 按 schema 渲染一个字段；prefix 用于列表项里的嵌套路径，如 items.3 */
  function fieldHtml(f, values, prefix, root) {
    const doc = root || values;
    const label = lang === 'en' ? (f.labelEn || f.label) : f.label;
    const hint = lang === 'en' ? (f.hintEn || f.hint || '') : (f.hint || '');
    const path = prefix ? `${prefix}.${f.key}` : f.key;
    // values 就是这一层的对象（顶层是 current.values，列表里是单行），值永远从它取
    const value = values?.[f.key];
    if (f.type === 'list') {
      const rows = Array.isArray(values[f.key]) ? values[f.key] : [];
      // 按钮携带完整点路径（含嵌套索引），区块页的字段表单据此读写任意深度的列表
      const rowKey = (i) => `${path}:${i}`;
      const allOpen = rows.length > 0 && rows.every((_, i) => openRows.has(rowKey(i)));
      const head = `<div class="tpl-list-head"><h2>${esc(label)}</h2>
        <span class="tpl-list-count">${rows.length}</span>
        <span class="spacer"></span>
        ${rows.length > 1 ? `<button class="btn-mini" data-list-toggle="${esc(path)}" data-open="${allOpen ? '0' : '1'}">${allOpen ? t('tplCollapseAll') : t('tplExpandAll')}</button>` : ''}
        <button class="btn-mini primary" data-list-add="${esc(path)}">+ ${t('tplListAdd')}</button></div>`;
      const body = rows.length ? rows.map((row, i) => {
        const open = openRows.has(rowKey(i));
        const sub = listRowSub(f, row, doc);
        return `<details class="tpl-list-row" data-list-row="${esc(rowKey(i))}" ${open ? 'open' : ''}>
          <summary class="tpl-list-row-head">
            <span class="tpl-caret" aria-hidden="true"></span>
            <span class="tpl-row-title">${esc(String(row[f.itemLabel || 'title'] || '') || `#${i + 1}`)}</span>
            ${sub ? `<span class="tpl-row-sub">${esc(sub)}</span>` : ''}
            <span class="spacer"></span>
            <button type="button" class="btn-mini" data-list-move="${esc(path)}" data-i="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="btn-mini" data-list-move="${esc(path)}" data-i="${i}" data-dir="1" ${i === rows.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="btn-mini danger" data-list-del="${esc(path)}" data-i="${i}">${t('delete')}</button>
          </summary>
          <div class="art-fields">${(f.fields || []).map((sub2) => fieldHtml(sub2, row, `${path}.${i}`, doc)).join('')}</div>
        </details>`;
      }).join('') : `<div class="empty small">${t('tplListEmpty')}</div>`;
      return `<div class="card tpl-list">${head}${hint ? `<p class="hint">${esc(hint)}</p>` : ''}${body}</div>`;
    }
    // 长文本字段默认 2 行就够，字段想高一点在 schema 里写 rows；span 让问题/答案这类占满一行
    const rowCount = Number(f.rows) > 0 ? Number(f.rows) : 2;
    const spanAttr = f.span === 'full' ? ' style="grid-column:1 / -1"'
      : Number(f.span) > 1 ? ` style="grid-column:span ${Number(f.span)}"` : '';
    let control;
    if (f.type === 'textarea') {
      const raw = String(value ?? '');
      // 答案这类值外层包着一层 <p>（前台按 HTML 渲染），编辑时剥掉壳，保存时原样补回
      const shown = f.unwrapP ? raw.replace(P_WRAP_RE, '$1') : raw;
      const wrapped = f.unwrapP && shown !== raw ? ' data-wrap-p="1"' : '';
      control = `<textarea rows="${rowCount}" data-f="${esc(path)}"${wrapped}>${esc(shown)}</textarea>`;
    }
    else if (f.type === 'lines') {
      // 字符串数组：一行一条，保存时按行拆回数组（空行丢弃）
      const lines = Array.isArray(value) ? value.map((x) => String(x ?? '')) : [];
      control = `<textarea rows="${rowCount}" data-f="${esc(path)}" data-lines="1">${esc(lines.join('\n'))}</textarea>`;
    }
    else if (f.type === 'select') {
      const src = f.optionsFrom ? (doc[f.optionsFrom] || []) : [];
      const opts = Array.isArray(f.options) && f.options.length
        ? f.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o))
        : src.map((o) => ({ value: String(o.id ?? o.value ?? ''), label: String(o.title ?? o.label ?? o.id ?? '') }));
      const cur = String(value ?? '');
      control = `<select data-f="${esc(path)}">${opts.length ? '' : `<option value="">${t('tplSelectEmpty')}</option>`}${opts.map((o) => `<option value="${esc(String(o.value))}" ${String(o.value) === cur ? 'selected' : ''}>${esc(o.label || String(o.value))}</option>`).join('')}</select>`;
    } else if (f.type === 'object') {
      // 内联对象：展开成一组子字段，路径为 key.subkey
      control = `<div class="art-fields">${(f.fields || []).map((sub) => fieldHtml(sub, value || {}, path, doc)).join('')}</div>`;
    } else if (f.media) control = `<div class="image-row"><input data-f="${esc(path)}" data-media-input value="${esc(String(value ?? ''))}" /></div>`;
    else control = `<input data-f="${esc(path)}" value="${esc(String(value ?? ''))}" />`;
    return `<div class="art-field"${spanAttr}><label>${esc(label)}</label>${control}${hint ? `<div class="field-hint">${esc(hint)}</div>` : ''}</div>`;
  }

  /** 折叠行的副标题：列表项里若有 select（如 FAQ 的所属分组），把所选值翻成中文标签 */
  function listRowSub(f, row, doc) {
    const sel = (f.fields || []).find((x) => x.type === 'select' && x.optionsFrom);
    if (!sel) return '';
    const cur = String(row?.[sel.key] ?? '');
    if (!cur) return '';
    const hitRow = (doc[sel.optionsFrom] || []).find((o) => String(o.id ?? o.value ?? '') === cur);
    return hitRow ? String(hitRow.title ?? hitRow.label ?? cur) : cur;
  }

  function pathSet(obj, path, val) {
    const parts = String(path).split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) cur = cur?.[parts[i]];
    if (cur) cur[parts[parts.length - 1]] = val;
  }

  /** 折叠状态：key 形如 builderCards:0 / items:3（列表字段名 + 行号） */
  const openRows = new Set();
  function removeOpenRow(key, i) {
    openRows.delete(`${key}:${i}`);
    for (const k of [...openRows]) {
      const [k0, i0] = k.split(':');
      const idx = Number(i0);
      if (k0 === key && idx > i) { openRows.delete(k); openRows.add(`${k0}:${idx - 1}`); }
    }
  }
  function swapOpenRows(key, i, j) {
    const a = openRows.has(`${key}:${i}`);
    const b = openRows.has(`${key}:${j}`);
    if (b) openRows.add(`${key}:${i}`); else openRows.delete(`${key}:${i}`);
    if (a) openRows.add(`${key}:${j}`); else openRows.delete(`${key}:${j}`);
  }

  async function openTemplateEditor(id) {
    const meta = templatePages.find((p) => p.id === id);
    if (!meta) return;
    let payload;
    try { payload = await api('/api/admin/pages?template=' + encodeURIComponent(id)); }
    catch (e) { setSaveState(e.message, 'err'); return; }
    current = { kind: 'template', id, meta, values: payload.values || {} };
    openRows.clear();
    drawTemplateEditor();
  }

  function drawTemplateEditor() {
    const { meta, values } = current;
    box.innerHTML = `
      <div class="art-head">
        <button class="btn-mini" id="tpl-back">← ${t('backList')}</button>
        <span class="badge">${t('tplPageBadge')}</span>
        <span class="badge">${esc(meta.path || '/')}</span>
        <span class="spacer"></span>
        <a class="btn-mini" href="${esc(frontHref(meta.path || '/'))}" target="_blank" rel="noopener">${t('viewFrontend')} ↗</a>
        <button class="btn primary" id="tpl-save">${t('save')}</button>
      </div>
      <div class="hint">${t('tplEditorHint')}<span class="source">${t('target')}: <code>data/systemPages.json · ${esc(meta.id)}</code></span></div>
      <div id="tpl-fields"></div>`;
    drawTemplateFields();
    document.getElementById('tpl-back').addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      dirty = false; drawList();
    });
    document.getElementById('tpl-save').addEventListener('click', async () => {
      try {
        setSaveState(t('saving'), '');
        await api('/api/admin/pages/template', { method: 'PUT', body: JSON.stringify({ id: current.id, values: current.values }) });
        dirty = false; setSaveState(t('tplSaved'), 'ok');
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }

  function drawTemplateFields() {
    const { meta, values } = current;
    const host = document.getElementById('tpl-fields');
    const scalarFields = (meta.fields || []).filter((f) => f.type !== 'list');
    const listFields = (meta.fields || []).filter((f) => f.type === 'list');
    host.innerHTML = (scalarFields.length
      ? `<div class="card art-fields">${scalarFields.map((f) => fieldHtml(f, values, '', values)).join('')}</div>` : '')
      + listFields.map((f) => fieldHtml(f, values, '', values)).join('');
    bindMediaPickers(host);
    host.querySelectorAll('[data-f]').forEach((inp) => {
      const ev = inp.tagName === 'SELECT' ? 'change' : 'input';
      inp.addEventListener(ev, () => {
        let v = inp.value;
        // 字符串数组字段：按行拆回数组，空行丢弃
        if (inp.dataset.lines === '1') v = v.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
        // 剥过 <p> 壳的字段：用户没自己写段落标签时，保存前把壳补回去，前台结构不变
        if (inp.dataset.wrapP === '1' && v.trim() && !/<p[\s>]/i.test(v)) v = `<p>${v}</p>`;
        pathSet(current.values, inp.dataset.f, v);
        dirty = true; setSaveState(t('unsaved'), 'warn');
      });
    });
    // 折叠状态记在 openRows 里，重渲染（增删/排序）后还能保持
    host.querySelectorAll('details.tpl-list-row').forEach((d) => {
      d.addEventListener('toggle', () => {
        if (d.open) openRows.add(d.dataset.listRow); else openRows.delete(d.dataset.listRow);
      });
    });
    // 折叠行里的按钮不能顺带把这一行展开
    const stop = (b) => b.addEventListener('click', (e) => e.stopPropagation());
    host.querySelectorAll('[data-list-add]').forEach((b) => b.addEventListener('click', () => {
      const f = (meta.fields || []).find((x) => x.key === b.dataset.listAdd);
      const row = {};
      for (const sub of f?.fields || []) {
        // 下拉默认选中第一个选项（如新问答默认落到第一个分组），省一次点击
        const first = sub.type === 'select' && sub.optionsFrom ? (current.values[sub.optionsFrom] || [])[0] : null;
        row[sub.key] = first ? String(first.id ?? first.value ?? '') : '';
      }
      const list = Array.isArray(current.values[f.key]) ? current.values[f.key] : [];
      list.push(row);
      current.values[f.key] = list;
      openRows.add(`${f.key}:${list.length - 1}`); // 新增的那条自动展开，直接可编辑
      dirty = true; setSaveState(t('unsaved'), 'warn');
      drawTemplateFields();
    }));
    host.querySelectorAll('[data-list-del]').forEach((b) => {
      stop(b);
      b.addEventListener('click', () => {
        const key = b.dataset.listDel;
        if (!confirm(t('tplDeleteRow'))) return;
        const i = Number(b.dataset.i);
        current.values[key].splice(i, 1);
        removeOpenRow(key, i);
        dirty = true; setSaveState(t('unsaved'), 'warn');
        drawTemplateFields();
      });
    });
    host.querySelectorAll('[data-list-move]').forEach((b) => {
      stop(b);
      b.addEventListener('click', () => {
        const key = b.dataset.listMove;
        const rows = current.values[key];
        const i = Number(b.dataset.i);
        const j = i + Number(b.dataset.dir);
        if (!rows || j < 0 || j >= rows.length) return;
        [rows[i], rows[j]] = [rows[j], rows[i]];
        swapOpenRows(key, i, j);
        dirty = true; setSaveState(t('unsaved'), 'warn');
        drawTemplateFields();
      });
    });
    host.querySelectorAll('[data-list-toggle]').forEach((b) => b.addEventListener('click', () => {
      const key = b.dataset.listToggle;
      const rows = Array.isArray(current.values[key]) ? current.values[key] : [];
      const expand = b.dataset.open === '1';
      rows.forEach((_, i) => { if (expand) openRows.add(`${key}:${i}`); else openRows.delete(`${key}:${i}`); });
      drawTemplateFields();
    }));
  }

  drawList();
}

// ---------------- 站点信息（site.ts · SITE） ----------------

async function renderSite(box, item, data) {
  const values = { ...data.values };
  let managerNames = [];
  try { managerNames = (await api('/api/admin/authors')).names || []; } catch { /* 没有用户表也能编辑 */ }
  function draw() {
    box.innerHTML = `
      <div class="card"><div class="art-fields">
        ${(item.fields || []).map((f) => {
          const label = pick(f, 'labelEn', 'label');
          if (f.type === 'textarea') return `<div class="art-field"><label>${esc(label)}</label><textarea data-site="${esc(f.key)}" rows="${Number(f.rows) || 4}">${esc(values[f.key] || '')}</textarea>${f.hint ? `<div class="field-hint">${esc(f.hint)}</div>` : ''}</div>`;
          if (f.type === 'user') {
            const cur = String(values[f.key] || '').trim();
            const opts = [...new Set([...managerNames, ...(cur ? [cur] : [])])];
            return `<div class="art-field"><label>${esc(label)}</label><select data-site="${esc(f.key)}">${opts.map((n) => `<option value="${esc(n)}" ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`;
          }
          return `<div class="art-field"><label>${esc(label)}</label><input data-site="${esc(f.key)}" ${/^(logo|favicon|image)$/i.test(f.key) ? 'data-media-input' : ''} value="${esc(values[f.key] || '')}" /></div>`;
        }).join('')}
      </div></div>
      <div class="toolbar" style="margin-top:14px"><button class="btn primary" id="site-save">${t('save')}</button></div>`;
    box.querySelectorAll('[data-site]').forEach((inp) => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => {
      values[inp.dataset.site] = inp.value;
      dirty = true; setSaveState(t('unsaved'), 'warn');
    }));
    bindMediaPickers(box);
    document.getElementById('site-save').addEventListener('click', async () => {
      try {
        setSaveState(t('saving'), '');
        await api('/api/admin/site', { method: 'PUT', body: JSON.stringify({ values }) });
        dirty = false; setSaveState(t('siteSaved'), 'ok');
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }
  draw();
}

// ---------------- 外观 → 样式（8 个语义色 + 字体） ----------------

function renderStyle(box, item, data) {
  const values = { ...(data.values || {}), colors: { ...((data.values || {}).colors || {}) } };
  const fields = item.fields || [];
  const colorFields = fields.filter((f) => f.type === 'color');
  const fontFields = fields.filter((f) => ['fontBody', 'fontHeading'].includes(f.key));
  const googleField = fields.find((f) => f.type === 'googleFont');
  const presets = item.googleFonts || [];
  const fallbacks = {
    primary: '#4f46e5', background: '#f7f8fa', text: '#1a1d21', textSecondary: '#8b919b',
    heading: '#1a1d21', link: '#4f46e5', onPrimary: '#ffffff', border: '#e8eaee',
  };
  const label = (f) => pick(f, 'labelEn', 'label');
  const hint = (f) => pick(f, 'hintEn', 'hint');

  function googleFamily(value) {
    return String(value || '').split(':')[0].replace(/\+/g, ' ').trim();
  }
  function applyGoogleLink(value) {
    let link = document.getElementById('intence-google-font');
    if (!value) { link?.remove(); return; }
    if (!link) {
      link = document.createElement('link');
      link.id = 'intence-google-font';
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    link.href = `https://fonts.googleapis.com/css2?family=${value}&display=swap`;
  }
  function changed() {
    applyThemeVars(values);
    dirty = true; setSaveState(t('unsaved'), 'warn');
  }

  function draw() {
    box.innerHTML = `
      <div class="card"><div class="art-fields">
        <div class="section-title">${lang === 'en' ? 'Colors' : '颜色'}</div>
        ${colorFields.map((f) => {
          const v = values.colors[f.key] || '';
          return `<div class="art-field" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <label style="min-width:132px">${esc(label(f))}</label>
            <input type="color" data-theme-color="${esc(f.key)}" value="${esc(v || fallbacks[f.key] || '#4f46e5')}" style="width:44px;height:30px;padding:0;border:1px solid var(--border);border-radius:6px;background:transparent;cursor:pointer" />
            <input type="text" data-theme-hex="${esc(f.key)}" value="${esc(v)}" placeholder="${lang === 'en' ? 'Default' : '留空 = 默认'}" style="width:150px" />
            ${hint(f) ? `<span class="field-hint" style="flex-basis:100%">${esc(hint(f))}</span>` : ''}
          </div>`;
        }).join('')}
      </div></div>
      <div class="card" style="margin-top:14px"><div class="art-fields">
        <div class="section-title">${lang === 'en' ? 'Fonts' : '字体'}</div>
        ${googleField ? `<div class="art-field"><label>${esc(label(googleField))}</label>
          <select data-theme-google>
            ${presets.map((p) => `<option value="${esc(p.value || '')}" ${p.value === values.googleFont ? 'selected' : ''}>${esc(p.label || p.value || '')}</option>`).join('')}
          </select>
          ${hint(googleField) ? `<div class="field-hint">${esc(hint(googleField))}</div>` : ''}
        </div>` : ''}
        ${fontFields.map((f) => `<div class="art-field"><label>${esc(label(f))}</label>
          <input type="text" data-theme-font="${esc(f.key)}" value="${esc(values[f.key] || '')}" placeholder="${lang === 'en' ? 'Default' : '留空 = 默认'}" />
          ${hint(f) ? `<div class="field-hint">${esc(hint(f))}</div>` : ''}
        </div>`).join('')}
      </div></div>
      <div class="toolbar" style="margin-top:14px">
        <button class="btn primary" id="theme-save">${t('save')}</button>
        <button class="btn-mini" id="theme-reset" style="margin-left:8px">${lang === 'en' ? 'Reset to default' : '恢复默认'}</button>
      </div>`;

    box.querySelectorAll('[data-theme-color]').forEach((inp) => inp.addEventListener('input', () => {
      values.colors[inp.dataset.themeColor] = inp.value;
      const hex = box.querySelector(`[data-theme-hex="${inp.dataset.themeColor}"]`);
      if (hex) hex.value = inp.value;
      changed();
    }));
    box.querySelectorAll('[data-theme-hex]').forEach((inp) => inp.addEventListener('input', () => {
      const v = inp.value.trim();
      const key = inp.dataset.themeHex;
      values.colors[key] = /^(#[0-9a-fA-F]{3,8}|[A-Za-z]{3,20}|(?:rgb|rgba|hsl|hsla|oklch|oklab)\([^;{}]+\))$/.test(v) ? v : '';
      const picker = box.querySelector(`[data-theme-color="${key}"]`);
      if (picker && /^#[0-9a-fA-F]{6}$/.test(values.colors[key])) picker.value = values.colors[key];
      changed();
    }));
    box.querySelectorAll('[data-theme-font]').forEach((inp) => inp.addEventListener('input', () => {
      values[inp.dataset.themeFont] = inp.value;
      changed();
    }));
    box.querySelector('[data-theme-google]')?.addEventListener('change', (e) => {
      const v = e.target.value;
      values.googleFont = v;
      if (v) {
        const family = googleFamily(v);
        values.fontBody = family;
        values.fontHeading = family;
        for (const inp of box.querySelectorAll('[data-theme-font]')) inp.value = values[inp.dataset.themeFont] || '';
      }
      applyGoogleLink(v);
      changed();
    });
    document.getElementById('theme-reset').addEventListener('click', () => {
      for (const key of Object.keys(values.colors)) values.colors[key] = '';
      for (const key of ['fontBody', 'fontHeading', 'googleFont']) values[key] = '';
      applyGoogleLink('');
      draw(); changed();
    });
    document.getElementById('theme-save').addEventListener('click', async () => {
      try {
        setSaveState(t('saving'), '');
        const saved = await api('/api/admin/theme', { method: 'PUT', body: JSON.stringify({ values }) });
        Object.assign(values, saved.values || values);
        values.colors = { ...((saved.values || values).colors || {}) };
        if (currentProjectInfo) currentProjectInfo.theme = values;
        applyThemeVars(values);
        dirty = false; setSaveState(t('siteSaved'), 'ok');
      } catch (e) { setSaveState(e.message, 'err'); }
    });
    applyThemeVars(values);
    applyGoogleLink(values.googleFont || '');
  }
  draw();
}

// ---------------- 页头（site.ts · NAV） ----------------

async function renderHeader(box, data) {
  let seq = 0;
  const toRows = (nodes, parentId = null, out = []) => {
    for (const n of nodes) {
      const row = { _id: ++seq, _parentId: parentId, label: n.label || '', href: n.href || '', hot: Boolean(n.hot) };
      out.push(row);
      toRows(n.children || [], row._id, out);
    }
    return out;
  };
  let rows = toRows(data.nav || []);
  const find = (id) => rows.find((r) => r._id === id);
  function chainOf(row) {
    const chain = [];
    let cur = row, guard = 0;
    while (cur && guard++ < 100) { chain.unshift(cur); cur = find(cur._parentId); }
    return chain;
  }
  function descendants(row) {
    const out = [];
    let changed = true;
    while (changed) {
      changed = false;
      for (const r of rows) {
        if (out.includes(r) || r === row) continue;
        if (r._parentId === row._id || out.some((x) => x._id === r._parentId)) { out.push(r); changed = true; }
      }
    }
    return out;
  }
  function buildTree() {
    const nodes = new Map(rows.map((r) => [r._id, { label: r.label.trim(), href: r.href.trim(), hot: Boolean(r.hot), children: [] }]));
    const root = [];
    for (const r of rows) {
      const node = nodes.get(r._id);
      const p = r._parentId ? nodes.get(r._parentId) : null;
      if (p) p.children.push(node); else root.push(node);
    }
    const prune = (list) => list.map((n) => { if (n.children.length) n.children = prune(n.children); else delete n.children; return n; });
    return prune(root);
  }
  function markDirty() { dirty = true; setSaveState(t('unsaved'), 'warn'); const b = document.getElementById('header-save'); if (b) b.disabled = false; }
  function draw() {
    box.innerHTML = `
      <div class="toolbar">
        <button class="btn-mini primary" id="header-add">+ ${t('headerAdd')}</button>
        <button class="btn primary" id="header-save" disabled>${t('saveAll')}</button>
        <span class="count">${rows.length}</span>
      </div>
      <div class="hint">${t('headerSaved')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('headerLabel')}</th><th>${t('headerHref')}</th><th>${t('headerHot')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${rows.map((r) => {
        const chain = chainOf(r);
        const sibs = rows.filter((x) => x._parentId === r._parentId);
        const sibAt = sibs.indexOf(r);
        return `<tr data-id="${r._id}">
          <td><div style="padding-left:${(chain.length - 1) * 20}px">${chain.length > 1 ? '<span class="sub">└ </span>' : ''}
            <span class="row-name" style="display:inline">${esc(r.label || '—')}</span></div></td>
          <td class="sub">${esc(r.href)}</td>
          <td>${r.hot ? '<span class="badge">HOT</span>' : '—'}</td>
          <td class="nowrap actions">
            <button class="btn-mini" data-act="edit">${t('edit')}</button>
            <button class="btn-mini" data-act="up" ${sibAt <= 0 ? 'disabled' : ''}>↑</button><button class="btn-mini" data-act="down" ${sibAt >= sibs.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="btn-mini" data-act="child">${t('catChildShort')}</button>
            <button class="btn-mini danger" data-act="del">${t('delete')}</button>
          </td></tr>`;
      }).join('')}</tbody></table></div>`;
    document.getElementById('header-add').addEventListener('click', () => {
      const row = { _id: ++seq, _parentId: null, label: '', href: '', hot: false };
      rows.push(row); markDirty(); drawHeaderEditor(row);
    });
    document.getElementById('header-save').addEventListener('click', save);
    box.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
      const row = find(Number(b.closest('tr').dataset.id));
      const act = b.dataset.act;
      if (act === 'edit') return drawHeaderEditor(row);
      if (act === 'del') {
        if (!confirm(t('catDeleteConfirm'))) return;
        const gone = new Set([row._id, ...descendants(row).map((x) => x._id)]);
        rows = rows.filter((r) => !gone.has(r._id));
      } else if (act === 'child') {
        const child = { _id: ++seq, _parentId: row._id, label: '', href: '', hot: false };
        rows.push(child); markDirty(); drawHeaderEditor(child); return;
      } else {
        const sibs = rows.filter((r) => r._parentId === row._parentId);
        const target = sibs[sibs.indexOf(row) + (act === 'up' ? -1 : 1)];
        if (!target) return;
        const mine = [row, ...descendants(row)], theirs = [target, ...descendants(target)];
        const positions = [...mine, ...theirs].map((x) => rows.indexOf(x)).sort((a, c) => a - c);
        const ordered = act === 'up' ? [...theirs, ...mine] : [...mine, ...theirs];
        positions.forEach((pos, i) => { rows[pos] = ordered[i]; });
      }
      markDirty(); draw();
    }));
  }
  function drawHeaderEditor(row) {
    const options = rows.filter((c) => c !== row && !descendants(row).includes(c)).map((c) =>
      `<option value="${c._id}" ${c._id === row._parentId ? 'selected' : ''}>${esc(chainOf(c).map((x) => x.label || '—').join(' › '))}</option>`).join('');
    box.innerHTML = `
      <div class="detail-head"><button class="btn-mini" id="nav-back">← ${t('backList')}</button>
        <h2>${esc(row.label || t('headerAdd'))}</h2>
        <span class="badge">${esc(t('headerHref'))}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="nav-done">${t('save')}</button></div>
      <div class="card art-fields">
        <div class="art-field"><label>${t('headerLabel')}</label><input data-hf="label" value="${esc(row.label)}" /></div>
        <div class="art-field"><label>${t('headerHref')}</label><input data-hf="href" value="${esc(row.href)}" />
          <div class="field-hint">${t('headerSaved')}</div></div>
        <div class="art-field"><label>${t('catParent')}</label>
          <select data-hf="parent"><option value="" ${!row._parentId ? 'selected' : ''}>${t('catTopLevel')}</option>${options}</select></div>
        <div class="art-checks"><label><input type="checkbox" data-hf="hot" ${row.hot ? 'checked' : ''} /> ${t('headerHot')}</label></div>
      </div>`;
    box.querySelector('#nav-back').addEventListener('click', draw);
    box.querySelector('#nav-done').addEventListener('click', async () => { await save(); draw(); });
    box.querySelectorAll('[data-hf]').forEach((inp) => inp.addEventListener(inp.type === 'checkbox' || inp.tagName === 'SELECT' ? 'change' : 'input', () => {
      const f = inp.dataset.hf;
      if (f === 'parent') row._parentId = inp.value ? Number(inp.value) : null;
      else if (f === 'hot') row.hot = inp.checked;
      else row[f] = inp.value;
      markDirty();
    }));
  }
  async function save() {
    for (const r of rows) {
      if (!r.label.trim() || !r.href.trim()) { setSaveState(t('headerLabel') + ' / ' + t('headerHref'), 'err'); return; }
    }
    try {
      setSaveState(t('saving'), '');
      await api('/api/admin/nav', { method: 'PUT', body: JSON.stringify({ nav: buildTree() }) });
      dirty = false; setSaveState(t('headerSaved'), 'ok');
      const btn = document.getElementById('header-save'); if (btn) btn.disabled = true;
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  draw();
}

// ---------------- 页脚（site.ts · FOOTER_COLUMNS / SOCIALS） ----------------

async function renderFooter(box, data) {
  const linksToText = (links) => (links || []).map((l) => `${l.label} | ${l.href}`).join('\n');
  const textToLinks = (text) => String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const i = line.indexOf('|');
    return i < 0 ? { label: line.trim(), href: '' } : { label: line.slice(0, i).trim(), href: line.slice(i + 1).trim() };
  });
  const socialsToText = (list) => (list || []).map((s) => `${s.label} | ${s.href} | ${s.icon || ''} | ${s.size || 22} | ${s.type || 'img'}`).join('\n');
  const textToSocials = (text) => String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const p = line.split('|').map((x) => x.trim());
    return { label: p[0] || '', href: p[1] || '', icon: p[2] || undefined, size: Number(p[3]) || 22, type: p[4] === 'rss' ? 'rss' : 'img' };
  });
  let columns = (data.columns || []).map((c) => ({
    title: c.title || '',
    links: (c.links || []).map((l) => ({ label: l.label || '', href: l.href || '' })),
  }));
  let socials = (data.socials || []).map((s) => ({
    label: s.label || '', href: s.href || '', icon: s.icon || '', size: Number(s.size) || 22, type: s.type || 'img',
  }));
  let editing = null; // { kind: 'column'|'social', i }
  function markDirty() { dirty = true; setSaveState(t('unsaved'), 'warn'); const b = document.getElementById('foot-save'); if (b) b.disabled = false; }
  function draw() {
    box.innerHTML = `
      <div class="toolbar"><button class="btn-mini primary" id="foot-add">+ ${t('footAdd')}</button>
        <button class="btn-mini" id="foot-social-add">+ ${t('footSocialAdd')}</button>
        <button class="btn primary" id="foot-save" ${dirty ? '' : 'disabled'}>${t('saveAll')}</button></div>
      <div class="card">
        <div class="section-title">${t('footColumns')}</div>
        ${columns.map((c, i) => `<div class="toolbar" style="margin:0;padding:11px 18px;border-bottom:1px solid var(--border-soft)">
          <span class="row-name">${esc(c.title || '—')}</span>
          <span class="sub">${t('footLinkCount', { count: c.links.length })}</span>
          <span class="spacer" style="flex:1"></span>
          <button class="btn-mini" data-col-edit="${i}">${t('edit')}</button>
          <button class="btn-mini danger" data-del-col="${i}">${t('delete')}</button>
        </div>`).join('') || `<div class="table-empty">${t('blockEmpty')}</div>`}
      </div>
      <div class="card" style="margin-top:14px">
        <div class="section-title">${t('footSocials')}</div>
        ${socials.map((s, i) => `<div class="toolbar" style="margin:0;padding:11px 18px;border-bottom:1px solid var(--border-soft)">
          <span class="row-name">${esc(s.label || '—')}</span><span class="sub">${esc(s.href)}</span>
          <span class="spacer" style="flex:1"></span>
          <button class="btn-mini" data-social-edit="${i}">${t('edit')}</button>
          <button class="btn-mini danger" data-social-del="${i}">${t('delete')}</button>
        </div>`).join('') || `<div class="table-empty">${t('blockEmpty')}</div>`}
      </div>`;
    box.querySelector('#foot-add').addEventListener('click', () => {
      columns.push({ title: '', links: [] }); markDirty(); drawColEditor(columns.length - 1);
    });
    box.querySelector('#foot-social-add').addEventListener('click', () => {
      socials.push({ label: '', href: '', icon: '', size: 22, type: 'img' }); markDirty(); drawSocialEditor(socials.length - 1);
    });
    box.querySelector('#foot-save').addEventListener('click', save);
    box.querySelectorAll('[data-col-edit]').forEach((b) => b.addEventListener('click', () => drawColEditor(Number(b.dataset.colEdit))));
    box.querySelectorAll('[data-del-col]').forEach((b) => b.addEventListener('click', () => { columns.splice(Number(b.dataset.delCol), 1); markDirty(); draw(); }));
    box.querySelectorAll('[data-social-edit]').forEach((b) => b.addEventListener('click', () => drawSocialEditor(Number(b.dataset.socialEdit))));
    box.querySelectorAll('[data-social-del]').forEach((b) => b.addEventListener('click', () => { socials.splice(Number(b.dataset.socialDel), 1); markDirty(); draw(); }));
  }
  function drawColEditor(i) {
    const c = columns[i];
    box.innerHTML = `
      <div class="detail-head"><button class="btn-mini" id="foot-back">← ${t('backList')}</button>
        <h2>${esc(c.title || t('footColumnTitle'))}</h2>
        <span class="spacer"></span><button class="btn primary" id="foot-done">${t('save')}</button></div>
      <div class="card art-fields"><div class="art-field"><label>${t('footColumnTitle')}</label><input id="foot-title" value="${esc(c.title)}" /></div></div>
      <div class="card">
        <div class="section-title">${t('footLinks')}<button class="btn-mini" id="foot-link-add">+ ${t('add')}</button></div>
        ${c.links.map((l, n) => `<div class="link-edit-row">
          <div class="art-field"><label>${t('headerLabel')}</label><input data-link-label="${n}" value="${esc(l.label)}" /></div>
          <div class="art-field"><label>${t('headerHref')}</label><input data-link-href="${n}" value="${esc(l.href)}" /></div>
          <button class="btn-mini danger" data-link-del="${n}">${t('delete')}</button></div>`).join('') || `<div class="table-empty">${t('blockEmpty')}</div>`}
      </div>`;
    box.querySelector('#foot-back').addEventListener('click', draw);
    box.querySelector('#foot-done').addEventListener('click', async () => { await save(); draw(); });
    box.querySelector('#foot-title').addEventListener('input', (e) => { c.title = e.target.value; markDirty(); });
    box.querySelector('#foot-link-add').addEventListener('click', () => { c.links.push({ label: '', href: '' }); markDirty(); drawColEditor(i); });
    box.querySelectorAll('[data-link-label]').forEach((inp) => inp.addEventListener('input', () => { c.links[Number(inp.dataset.linkLabel)].label = inp.value; markDirty(); }));
    box.querySelectorAll('[data-link-href]').forEach((inp) => inp.addEventListener('input', () => { c.links[Number(inp.dataset.linkHref)].href = inp.value; markDirty(); }));
    box.querySelectorAll('[data-link-del]').forEach((b) => b.addEventListener('click', () => { c.links.splice(Number(b.dataset.linkDel), 1); markDirty(); drawColEditor(i); }));
  }
  function drawSocialEditor(i) {
    const s = socials[i];
    box.innerHTML = `
      <div class="detail-head"><button class="btn-mini" id="foot-back">← ${t('backList')}</button>
        <h2>${esc(s.label || t('footSocialAdd'))}</h2>
        <span class="spacer"></span><button class="btn primary" id="foot-done">${t('save')}</button></div>
      <div class="card art-fields">
        <div class="art-field"><label>${t('headerLabel')}</label><input data-sf="label" value="${esc(s.label)}" /></div>
        <div class="art-field"><label>${t('headerHref')}</label><input data-sf="href" value="${esc(s.href)}" /></div>
        <div class="art-field"><label>${t('toolIcon')}</label><input data-sf="icon" value="${esc(s.icon)}" /></div>
        <div class="art-field"><label>Size</label><input data-sf="size" type="number" value="${esc(s.size)}" /></div>
        <div class="art-field"><label>Type</label><select data-sf="type"><option value="img" ${s.type !== 'rss' ? 'selected' : ''}>img</option><option value="rss" ${s.type === 'rss' ? 'selected' : ''}>rss</option></select></div>
      </div>`;
    box.querySelector('#foot-back').addEventListener('click', draw);
    box.querySelector('#foot-done').addEventListener('click', async () => { await save(); draw(); });
    box.querySelectorAll('[data-sf]').forEach((inp) => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => {
      s[inp.dataset.sf] = inp.dataset.sf === 'size' ? Number(inp.value) || 22 : inp.value; markDirty();
    }));
  }
  async function save() {
    try {
      setSaveState(t('saving'), '');
      await api('/api/admin/footer', { method: 'PUT', body: JSON.stringify({
        columns: columns.map((c) => ({ title: c.title.trim(), links: c.links.map((l) => ({ label: l.label.trim(), href: l.href.trim() })) })),
        socials: socials.map((s) => ({ label: s.label.trim(), href: s.href.trim(), icon: s.icon || undefined, size: Number(s.size) || 22, type: s.type === 'rss' ? 'rss' : 'img' })),
      }) });
      dirty = false; setSaveState(t('footSaved'), 'ok');
      const btn = box.querySelector('#foot-save'); if (btn) btn.disabled = true;
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  draw();
}

// ---------------- 区块管理器（promos.ts，区块定义来自清单） ----------------

async function renderBlocks(box, data) {
  let blocks = (data.blocks || []).map((b) => ({ ...b, value: JSON.parse(JSON.stringify(b.value)) }));
  let tab = blocks[0]?.slug;
  function current() { return blocks.find((b) => b.slug === tab); }
  function markDirty() { dirty = true; setSaveState(t('unsaved'), 'warn'); const b = document.getElementById('block-save'); if (b) b.disabled = false; }
  function draw() {
    box.innerHTML = `
      <div class="toolbar">
        ${blocks.map((b) => `<button class="chip ${b.slug === tab ? 'active' : ''}" data-tab="${esc(b.slug)}">${esc(pick(b, 'nameEn', 'name'))}</button>`).join('')}
        <button class="btn primary" id="block-save" disabled>${t('saveAll')}</button>
      </div>
      <div class="hint">${t('blocksScopeHint')} ${t('blockSaved')} · <code>${esc(current()?.file || '')}</code></div>
      <div id="block-body"></div>`;
    box.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      tab = b.dataset.tab; dirty = false; draw();
    }));
    document.getElementById('block-save').addEventListener('click', save);
    const block = current();
    if (!block) return;
    const body = document.getElementById('block-body');
    if (block.kind === 'list') {
      const rows = Array.isArray(block.value) ? block.value : [];
      const labelOf = (r) => String(r.title || r.name || r.label || r.text || r.linkText || r.image || r.link || r.slug || '—').slice(0, 50);
      body.innerHTML = `
        <div class="toolbar"><button class="btn-mini primary" id="block-add">+ ${t('blockAdd')}</button><span class="count">${rows.length}</span></div>
        ${rows.length ? `<div class="card">${rows.map((r, i) => `
          <div class="toolbar" style="margin:0;padding:10px 18px;border-bottom:1px solid var(--border-soft)">
            <span class="row-name">${esc(labelOf(r))}</span>
            <span class="spacer" style="flex:1"></span>
            <button class="btn-mini" data-edit="${i}">${t('edit')}</button>
            <button class="btn-mini" data-up="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button class="btn-mini" data-down="${i}" ${i === rows.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="btn-mini danger" data-del="${i}">${t('delete')}</button>
          </div>`).join('')}</div>` : `<div class="card"><div class="empty small">${t('blockEmpty')}</div></div>`}`;
      document.getElementById('block-add').addEventListener('click', () => {
        const row = {}; for (const f of block.fields) row[f.key] = f.type === 'checkbox' ? false : f.type === 'number' ? 0 : '';
        block.value.push(row); markDirty(); drawBlockItem(block, block.value.length - 1);
      });
      body.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => drawBlockItem(block, Number(b.dataset.edit))));
      body.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => { block.value.splice(Number(b.dataset.del), 1); markDirty(); draw(); }));
      body.querySelectorAll('[data-up],[data-down]').forEach((b) => b.addEventListener('click', () => {
        const i = Number(b.dataset.up ?? b.dataset.down);
        const j = b.dataset.up !== undefined ? i - 1 : i + 1;
        [block.value[i], block.value[j]] = [block.value[j], block.value[i]];
        markDirty(); draw();
      }));
    } else {
      body.innerHTML = `<div class="card"><div class="art-fields">${block.fields.map((f) => {
        const label = esc(pick(f, 'labelEn', 'label'));
        const v = block.value[f.key];
        if (f.type === 'checkbox') return `<div class="art-field"><label><input type="checkbox" data-f="${esc(f.key)}" ${v ? 'checked' : ''} /> ${label}</label></div>`;
        if (f.type === 'textarea') return `<div class="art-field"><label>${label}</label><textarea data-f="${esc(f.key)}" rows="3">${esc(v ?? '')}</textarea></div>`;
        return `<div class="art-field"><label>${label}</label><input data-f="${esc(f.key)}" type="${f.type === 'number' ? 'number' : 'text'}" value="${esc(v ?? '')}" /></div>`;
      }).join('')}</div></div>`;
      body.querySelectorAll('[data-f]').forEach((inp) => inp.addEventListener(inp.type === 'checkbox' ? 'change' : 'input', () => {
        block.value[inp.dataset.f] = inp.type === 'checkbox' ? inp.checked : (inp.type === 'number' ? Number(inp.value) || 0 : inp.value);
        markDirty();
      }));
    }
  }
  function drawBlockItem(block, i) {
    const row = block.value[i];
    box.innerHTML = `
      <div class="detail-head"><button class="btn-mini" id="bi-back">← ${t('backList')}</button>
        <h2>${esc(pick(block, 'nameEn', 'name'))}</h2>
        <span class="spacer"></span>
        <button class="btn primary" id="bi-save">${t('save')}</button></div>
      <div class="card art-fields">${block.fields.map((f) => {
        const label = esc(pick(f, 'labelEn', 'label'));
        if (f.type === 'checkbox') return `<div class="art-field"><label><input data-bf="${esc(f.key)}" type="checkbox" ${row[f.key] ? 'checked' : ''} /> ${label}</label></div>`;
        if (f.type === 'textarea' || String(row[f.key] ?? '').length > 60)
          return `<div class="art-field"><label>${label}</label><textarea data-bf="${esc(f.key)}" rows="3">${esc(row[f.key] ?? '')}</textarea></div>`;
        return `<div class="art-field"><label>${label}</label><input data-bf="${esc(f.key)}" type="${f.type === 'number' ? 'number' : 'text'}" value="${esc(row[f.key] ?? '')}" /></div>`;
      }).join('')}</div>`;
    box.querySelector('#bi-back').addEventListener('click', draw);
    box.querySelector('#bi-save').addEventListener('click', async () => { await save(); draw(); });
    box.querySelectorAll('[data-bf]').forEach((inp) => inp.addEventListener(inp.type === 'checkbox' ? 'change' : 'input', () => {
      row[inp.dataset.bf] = inp.type === 'checkbox' ? inp.checked : (inp.type === 'number' ? Number(inp.value) || 0 : inp.value);
      markDirty();
    }));
  }
  async function save() {
    const block = current();
    if (!block) return;
    try {
      setSaveState(t('saving'), '');
      await api('/api/admin/blocks', { method: 'PUT', body: JSON.stringify({ slug: block.slug, value: block.value }) });
      dirty = false; setSaveState(t('blockSaved'), 'ok');
      const btn = document.getElementById('block-save'); if (btn) btn.disabled = true;
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  draw();
}

// ---------------- 分类（一个菜单，类目树 + 标签两个 tab） ----------------

async function renderTaxonomy(box, data, item, taxApi = '/api/admin/taxonomy') {
  // 「分类」菜单只管文章分类（taxonomy.json#categories）；联盟的类目/标签复用同一套树形编辑器，
  // 通过 taxApi 带 ?scope=affiliate 读写产品分类 + 标签，界面与操作完全一致。
  const showTabs = (item?.tabs || []).map((x) => x.slug);
  let seq = 0;
  const blank = (parentId = null) => ({ _id: ++seq, _parentId: parentId, slug: '', name: '', description: '', legacyPath: '', aliases: [], legacyAliases: [] });
  const toRows = (nodes, parentId = null, out = []) => {
    for (const n of nodes) {
      const row = { ...n, _id: ++seq, _parentId: parentId, aliases: n.aliases || [], legacyAliases: n.legacyAliases || [] };
      out.push(row);
      toRows(n.children || [], row._id, out);
    }
    return out;
  };
  let rows = toRows(data.tree || []);
  let tags = (data.tags || []).map((x) => ({ ...x }));
  let tab = 'categories';
  let query = '';
  let catEdit = null;  // { mode: 'new'|'edit', row, backup }
  let tagEdit = null;

  const catCounts = {};
  const tagCounts = {};
  try {
    const arts = await api('/api/admin/articles');
    for (const a of (arts.articles || [])) {
      if (a.category) catCounts[a.category] = (catCounts[a.category] || 0) + 1;
      for (const name of (a.tags || [])) tagCounts[name] = (tagCounts[name] || 0) + 1;
    }
  } catch { /* 没配文章数据源时只显示 0 */ }

  const find = (id) => rows.find((r) => r._id === id);
  function chainOf(row) {
    const chain = [];
    let cur = row, guard = 0;
    while (cur && guard++ < 100) { chain.unshift(cur); cur = find(cur._parentId); }
    return chain;
  }
  function descendants(row) {
    const out = [];
    let changed = true;
    while (changed) {
      changed = false;
      for (const r of rows) {
        if (out.includes(r) || r === row) continue;
        if (r._parentId === row._id || out.some((x) => x._id === r._parentId)) { out.push(r); changed = true; }
      }
    }
    return out;
  }
  function buildTree() {
    const nodes = new Map(rows.map((r) => [r._id, {
      slug: String(r.slug || '').trim(), name: String(r.name || '').trim(),
      description: String(r.description || '').trim() || undefined,
      legacyPath: String(r.legacyPath || '').trim() || undefined,
      legacyAliases: r.legacyAliases?.length ? r.legacyAliases : undefined,
      aliases: r.aliases?.length ? r.aliases : undefined,
      children: [],
    }]));
    const root = [];
    for (const r of rows) {
      const node = nodes.get(r._id);
      const parent = r._parentId ? nodes.get(r._parentId) : null;
      if (parent) parent.children.push(node); else root.push(node);
    }
    const prune = (list) => list.map((n) => {
      if (n.children.length) n.children = prune(n.children); else delete n.children;
      for (const k of Object.keys(n)) if (n[k] === undefined) delete n[k];
      return n;
    });
    return prune(root);
  }

  /** 写回 taxonomy；成功返回 true。列表里的排序 / 删除 / 详情保存都走这里 */
  async function persist() {
    for (const r of rows) {
      if (!String(r.slug || '').trim()) { setSaveState(t('slugRequired') + ' · ' + (r.name || '—'), 'err'); return false; }
      if (!String(r.name || '').trim()) { setSaveState(t('catName') + ' · ' + r.slug, 'err'); return false; }
    }
    for (const tag of tags) {
      if (!String(tag.name || '').trim() || !String(tag.slug || '').trim()) { setSaveState(t('tagName') + ' / ' + t('tagSlug'), 'err'); return false; }
    }
    try {
      setSaveState(t('saving'), '');
      const res = await api(taxApi, { method: 'PUT', body: JSON.stringify({ tree: buildTree(), tags }) });
      const fresh = await api(taxApi);
      seq = 0; rows = toRows(fresh.tree); tags = fresh.tags.map((x) => ({ ...x }));
      dirty = false;
      setSaveState(t('catSaved') + ' · ' + res.categories + ' / ' + res.tags, 'ok');
      return true;
    } catch (e) { setSaveState(e.message, 'err'); return false; }
  }

  function draw() {
    const allTabs = [['categories', 'catTree'], ['tags', 'catTags']];
    const tabs = showTabs.length ? allTabs.filter(([v]) => showTabs.includes(v)) : allTabs;
    if (!tabs.some(([v]) => v === tab)) tab = tabs[0][0];
    box.innerHTML = `
      <div class="toolbar">
        ${tabs.map(([v, k]) => `<button class="chip ${tab === v ? 'active' : ''}" data-tab="${v}">${t(k)}</button>`).join('')}
        <span class="count" id="tax-count"></span>
      </div>
      <div id="tax-body"></div>`;
    box.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      tab = b.dataset.tab; dirty = false; catEdit = null; tagEdit = null; draw();
    }));
    if (tab === 'categories') drawCategories(); else drawTags();
  }

  function drawCategories() {
    if (catEdit) return drawCatEditor();
    const shown = query ? rows.filter((r) => {
      const chain = chainOf(r).map((x) => x.name || x.slug || '').join(' ').toLowerCase();
      return (chain + ' ' + (r.slug || '')).includes(query.toLowerCase());
    }) : rows;
    const info = paginate('tax-cat', shown);
    document.getElementById('tax-count').textContent = `${shown.length} / ${rows.length}`;
    document.getElementById('tax-body').innerHTML = `
      <div class="toolbar">
        <button class="btn-mini primary" id="cat-add">+ ${t('catAdd')}</button>
        <input class="search" id="cat-search" placeholder="${t('search')}" value="${esc(query)}" style="margin-left:auto" />
      </div>
      <div class="hint">${t('catSaved')} · ${t('slugTip')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('catName')}</th><th>${t('catSlug')}</th><th>${t('catArticles')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((r) => {
        const chain = chainOf(r);
        const depth = chain.length - 1;
        const sibs = rows.filter((x) => x._parentId === r._parentId);
        const sibAt = sibs.indexOf(r);
        return `<tr data-id="${r._id}">
          <td><span class="cat-indent" style="padding-left:${depth * 18}px"></span>${depth > 0 ? '<span class="muted-dash">— </span>' : ''}<span class="row-name" style="display:inline">${esc(r.name || '—')}</span></td>
          <td><code>${esc(r.slug)}</code></td>
          <td>${catCounts[r.name] || 0}</td>
          <td class="nowrap"><button class="btn-mini" data-act="edit">${t('edit')}</button>
            <button class="btn-mini" data-act="child">${t('catChildShort')}</button>
            <button class="btn-mini" data-act="up" ${sibAt <= 0 ? 'disabled' : ''}>↑</button>
            <button class="btn-mini" data-act="down" ${sibAt >= sibs.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="btn-mini danger" data-act="del">${t('delete')}</button></td>
        </tr>`;
      }).join('') || `<tr><td colspan="4"><div class="table-empty">${t('catAddForm')}</div></td></tr>`}</tbody></table></div>
      ${pagerHtml('tax-cat', info, query ? t('filteredNote', { count: rows.length }) : '')}`;
    bindPager(box, 'tax-cat', drawCategories);
    const search = document.getElementById('cat-search');
    search.addEventListener('input', () => {
      query = search.value; pageState['tax-cat'] = 1;
      const pos = search.selectionStart;
      drawCategories();
      const s2 = document.getElementById('cat-search');
      s2.focus(); s2.setSelectionRange(pos, pos);
    });
    document.getElementById('cat-add').addEventListener('click', () => {
      catEdit = { mode: 'new', row: blank() }; drawCatEditor();
    });
    box.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
      const row = find(Number(b.closest('tr').dataset.id));
      const act = b.dataset.act;
      if (act === 'edit') { catEdit = { mode: 'edit', row, backup: { ...row } }; drawCatEditor(); return; }
      if (act === 'child') { catEdit = { mode: 'new', row: blank(row._id) }; drawCatEditor(); return; }
      if (act === 'del') {
        if (!confirm(t('catDeleteConfirm'))) return;
        const backup = rows.slice();
        const gone = new Set([row._id, ...descendants(row).map((x) => x._id)]);
        rows = rows.filter((r) => !gone.has(r._id));
        const ok = await persist();
        if (!ok) rows = backup;
        drawCategories();
        return;
      }
      const sibs = rows.filter((r) => r._parentId === row._parentId);
      const target = sibs[sibs.indexOf(row) + (act === 'up' ? -1 : 1)];
      if (!target) return;
      const mine = [row, ...descendants(row)];
      const theirs = [target, ...descendants(target)];
      const positions = [...mine, ...theirs].map((x) => rows.indexOf(x)).sort((a, c) => a - c);
      const ordered = act === 'up' ? [...theirs, ...mine] : [...mine, ...theirs];
      const backup = rows.slice();
      positions.forEach((pos, i) => { rows[pos] = ordered[i]; });
      const ok = await persist();
      if (!ok) rows = backup;
      drawCategories();
    }));
  }

  function drawCatEditor() {
    const f = catEdit;
    const r = f.row;
    const parentOptions = rows.filter((c) => c !== r && !descendants(r).includes(c)).map((c) => {
      const label = chainOf(c).map((x) => x.name || x.slug || '—').join(' › ');
      return `<option value="${c._id}" ${c._id === r._parentId ? 'selected' : ''}>${esc(label)}</option>`;
    }).join('');
    document.getElementById('tax-body').innerHTML = `
      <div class="detail-head">
        <button class="btn-mini" id="cat-back">← ${t('backList')}</button>
        <h2>${f.mode === 'new' ? t('catAddForm') : t('catEditForm')}</h2>
        <span class="badge">${esc(r.slug || '')}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="cat-save">${t('save')}</button>
      </div>
      <div class="card">
        <div class="art-fields form-grid">
          <div class="art-field"><label>${t('catName')}</label><input data-caf="name" value="${esc(r.name)}" /></div>
          <div class="art-field"><label>${t('catSlug')}</label><input data-caf="slug" value="${esc(r.slug)}" /><div class="field-hint">${t('slugTip')}</div></div>
          <div class="art-field"><label>${t('catParent')}</label>
            <select data-caf="parent"><option value="" ${!r._parentId ? 'selected' : ''}>${t('catTopLevel')}</option>${parentOptions}</select></div>
          <div class="art-field full"><label>${t('catDesc')}</label><textarea data-caf="description" rows="3">${esc(r.description || '')}</textarea></div>
        </div>
        <div class="art-fields" style="padding-top:0">
          <details class="wp-advanced"><summary>${t('catAdvanced')}</summary>
            <div class="art-field"><label>${t('catLegacy')}</label><input data-caf="legacyPath" value="${esc(r.legacyPath || '')}" /></div>
            <div class="art-field"><label>${t('catAliases')}</label><input data-caf="aliases" value="${esc((r.aliases || []).join(', '))}" /></div>
            <div class="art-field"><label>${t('catLegacyAliases')}</label><input data-caf="legacyAliases" value="${esc((r.legacyAliases || []).join(', '))}" /></div>
          </details>
        </div>
      </div>`;
    document.getElementById('cat-back').addEventListener('click', () => {
      if (f.mode === 'edit') Object.assign(f.row, f.backup);
      catEdit = null; dirty = false; drawCategories();
    });
    document.querySelectorAll('[data-caf]').forEach((inp) => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => {
      const k = inp.dataset.caf;
      if (k === 'parent') r._parentId = inp.value ? Number(inp.value) : null;
      else if (k === 'aliases' || k === 'legacyAliases') r[k] = inp.value.split(',').map((x) => x.trim()).filter(Boolean);
      else r[k] = inp.value;
      dirty = true; setSaveState(t('unsaved'), 'warn');
    }));
    document.getElementById('cat-save').addEventListener('click', async () => {
      if (!String(r.name || '').trim()) { setSaveState(t('catName'), 'err'); return; }
      if (!String(r.slug || '').trim()) { setSaveState(t('slugRequired'), 'err'); return; }
      if (f.mode === 'new') rows.push(r);
      const backup = rows.slice();
      const ok = await persist();
      if (!ok) { rows = backup; return; }
      catEdit = null; dirty = false; drawCategories();
    });
  }

  function drawTags() {
    if (tagEdit) return drawTagEditor();
    const shown = query ? tags.filter((x) => (x.name + x.slug).toLowerCase().includes(query.toLowerCase())) : tags;
    const info = paginate('tax-tag', shown);
    document.getElementById('tax-count').textContent = `${shown.length} / ${tags.length}`;
    document.getElementById('tax-body').innerHTML = `
      <div class="toolbar">
        <button class="btn-mini primary" id="tag-add">+ ${t('tagAdd')}</button>
        <input class="search" id="tag-search" placeholder="${t('search')}" value="${esc(query)}" style="margin-left:auto" />
      </div>
      <div class="hint">${t('slugTip')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('tagName')}</th><th>${t('tagSlug')}</th><th>${t('tagCount')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((r) => `<tr data-id="${tags.indexOf(r)}">
        <td><span class="row-name">${esc(r.name)}</span></td>
        <td><code>${esc(r.slug)}</code></td>
        <td>${Math.max(Number(r.count) || 0, tagCounts[r.name] || 0)}</td>
        <td class="nowrap"><button class="btn-mini" data-edit="${tags.indexOf(r)}">${t('edit')}</button>
          <button class="btn-mini danger" data-del="${tags.indexOf(r)}">${t('delete')}</button></td>
      </tr>`).join('') || `<tr><td colspan="4"><div class="table-empty">${t('tagAddForm')}</div></td></tr>`}</tbody></table></div>
      ${pagerHtml('tax-tag', info, query ? t('filteredNote', { count: tags.length }) : '')}`;
    bindPager(box, 'tax-tag', drawTags);
    const search = document.getElementById('tag-search');
    search.addEventListener('input', () => {
      query = search.value; pageState['tax-tag'] = 1;
      const pos = search.selectionStart;
      drawTags();
      const s2 = document.getElementById('tag-search');
      s2.focus(); s2.setSelectionRange(pos, pos);
    });
    document.getElementById('tag-add').addEventListener('click', () => {
      tagEdit = { mode: 'new', row: { name: '', slug: '', count: 0 } }; drawTagEditor();
    });
    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      const row = tags[Number(b.dataset.edit)];
      tagEdit = { mode: 'edit', row, backup: { ...row } }; drawTagEditor();
    }));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm(t('tagDeleteConfirm'))) return;
      const backup = tags.slice();
      tags.splice(Number(b.dataset.del), 1);
      const ok = await persist();
      if (!ok) tags = backup;
      drawTags();
    }));
  }

  function drawTagEditor() {
    const f = tagEdit;
    const tg = f.row;
    document.getElementById('tax-body').innerHTML = `
      <div class="detail-head">
        <button class="btn-mini" id="tag-back">← ${t('backList')}</button>
        <h2>${f.mode === 'new' ? t('tagAddForm') : t('tagEditForm')}</h2>
        <span class="badge">${esc(tg.slug || '')}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="tag-save">${t('save')}</button>
      </div>
      <div class="card">
        <div class="art-fields">
          <div class="art-field"><label>${t('tagName')}</label><input data-tgf="name" value="${esc(tg.name)}" /></div>
          <div class="art-field"><label>${t('tagSlug')}</label><input data-tgf="slug" value="${esc(tg.slug)}" /><div class="field-hint">${t('slugTip')}</div></div>
          <div class="art-field"><label>${t('tagCount')}</label><input value="${Math.max(Number(tg.count) || 0, tagCounts[tg.name] || 0)}" readonly /></div>
        </div>
      </div>`;
    document.getElementById('tag-back').addEventListener('click', () => {
      if (f.mode === 'edit') Object.assign(f.row, f.backup);
      tagEdit = null; dirty = false; drawTags();
    });
    document.querySelectorAll('[data-tgf]').forEach((inp) => inp.addEventListener('input', () => {
      tg[inp.dataset.tgf] = inp.value; dirty = true; setSaveState(t('unsaved'), 'warn');
    }));
    document.getElementById('tag-save').addEventListener('click', async () => {
      if (!String(tg.name || '').trim() || !String(tg.slug || '').trim()) { setSaveState(t('tagName') + ' / ' + t('tagSlug'), 'err'); return; }
      if (f.mode === 'new') tags.push(tg);
      const backup = tags.slice();
      const ok = await persist();
      if (!ok) { tags = backup; return; }
      tagEdit = null; dirty = false; drawTags();
    });
  }
  draw();
}

// ---------------- 联盟类目 / 标签：词条 + 产品分配（参考 susilky 的两栏版式） ----------------

// ---------------- 评论 ----------------

async function renderComments(box, data) {
  let status = 'all';
  let source = 'all';
  let list = data.comments || [];
  const titles = {};
  try {
    const arts = await api('/api/admin/articles');
    for (const a of (arts.articles || [])) titles[a.slug] = a.title;
  } catch { /* 项目没配文章时只显示 slug */ }

  function filtered() {
    return list.filter((c) => source === 'all'
      || (source === 'guestbook' ? c.slug === GUESTBOOK_SLUG : c.slug !== GUESTBOOK_SLUG));
  }
  function pageLabel(c) {
    if (c.slug === GUESTBOOK_SLUG) return t('sourceGuestbook');
    return c.page_title || titles[c.slug] || c.slug;
  }
  function pageHref(c) {
    return c.slug === GUESTBOOK_SLUG ? '/faq-leave-message/' : ('/' + c.slug + '/');
  }
  async function refresh() {
    const d = await api('/api/admin/comments?status=' + status);
    list = d.comments || [];
    draw();
    refreshPendingCount();
  }
  function draw() {
    const info = paginate('comments', filtered());
    const filters = [['all', 'statusAll'], ['pending', 'statusPending'], ['approved', 'statusApproved'], ['spam', 'statusSpam']];
    box.innerHTML = `
      <div class="toolbar">
        ${filters.map(([v, k]) => `<button class="chip ${status === v ? 'active' : ''}" data-status="${v}">${t(k)}</button>`).join('')}
        <select id="cm-source" aria-label="${t('sourceAll')}">
          <option value="all" ${source === 'all' ? 'selected' : ''}>${t('sourceAll')}</option>
          <option value="guestbook" ${source === 'guestbook' ? 'selected' : ''}>${t('sourceGuestbook')}</option>
          <option value="article" ${source === 'article' ? 'selected' : ''}>${t('sourceArticle')}</option>
        </select>
        <button class="btn-mini" id="cm-refresh">${t('refresh')}</button>
        <span class="count">${info.count}</span>
      </div>
      ${info.count ? `<div class="card"><table class="data-table"><thead><tr>
        <th>${t('who')}</th><th>${t('content')}</th><th>${t('page')}</th><th>${t('date')}</th><th>${t('status')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((c) => `
        <tr data-key="${esc(c.key)}">
          <td class="nowrap">${avatarHtml(c.name)}${esc(c.name)}${c.isAdmin ? ` <span class="badge">${t('siteOwner')}</span>` : ''}<div class="sub">${esc(c.email || '')}</div></td>
          <td><div class="comment-body">${esc(c.content)}</div>${c.reply_to ? `<div class="sub">${t('replyMark')}</div>` : ''}</td>
          <td><a href="${esc(pageHref(c))}" target="_blank" rel="noopener">${esc(pageLabel(c))}</a></td>
          <td class="nowrap">${esc(String(c.created || '').slice(0, 16).replace('T', ' '))}</td>
          <td><span class="status status-${esc(c.status)}">${t('status' + c.status.charAt(0).toUpperCase() + c.status.slice(1))}</span></td>
          <td class="nowrap actions">
            ${c.status !== 'approved' ? `<button class="btn-mini" data-act="approve">${t('approve')}</button>` : ''}
            ${c.status !== 'spam' ? `<button class="btn-mini" data-act="spam">${t('spam')}</button>` : ''}
            <button class="btn-mini" data-act="reply">${t('reply')}</button>
            <button class="btn-mini danger" data-act="delete">${t('delete')}</button>
          </td>
        </tr>`).join('')}</tbody></table></div>`
      : `<div class="card"><div class="empty small">${t('noComments')}</div></div>`}
      ${pagerHtml('comments', info)}`;
    box.querySelectorAll('[data-status]').forEach((b) => b.addEventListener('click', () => {
      status = b.dataset.status; pageState.comments = 1; refresh();
    }));
    box.querySelector('#cm-source').addEventListener('change', (e) => {
      source = e.target.value; pageState.comments = 1; draw();
    });
    box.querySelector('#cm-refresh').addEventListener('click', refresh);
    bindPager(box, 'comments', draw);
    box.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => onCommentAction(b)));
  }
  async function onCommentAction(btn) {
    const key = btn.closest('tr').dataset.key;
    const act = btn.dataset.act;
    if (act === 'delete' && !confirm(t('deleteCommentConfirm'))) return;
    const body = { key, action: act };
    if (act === 'reply') {
      const content = prompt(t('replyPlaceholder'));
      if (!content) return;
      body.content = content;
    }
    try {
      await api('/api/admin/comments', { method: 'POST', body: JSON.stringify(body) });
      setSaveState(t('saved'), 'ok');
      await refresh();
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  draw();
}

// ---------------- 联盟产品：products/*.json / products.ts（列表 + 详情编辑） ----------------

const PRODUCT_LABELS = {
  slug: ['slug', 'Slug'], name: ['产品名', 'Name'], brand: ['品牌', 'Brand'], platform: ['平台', 'Platform'],
  categories: ['分类', 'Categories'], price: ['价格', 'Price'], regularPrice: ['原价', 'Regular price'],
  currency: ['币种', 'Currency'], affiliate_url: ['联盟链接', 'Affiliate URL'], officialUrl: ['官网链接', 'Official URL'],
  officialLabel: ['官网按钮文字', 'Official label'], demoUrl: ['演示链接', 'Demo URL'],
  image: ['图片', 'Image'], image_url: ['主图', 'Image'], images: ['图库', 'Gallery'], gallery: ['图库', 'Gallery'],
  short: ['简介', 'Short'], summary: ['简介', 'Summary'], description: ['详细描述', 'Description'],
  shortDescription: ['短描述', 'Short description'], features: ['特点', 'Features'], specs: ['规格', 'Specs'],
  pros: ['优点', 'Pros'], cons: ['缺点', 'Cons'], detailBlocks: ['详情块', 'Detail blocks'],
  rating: ['评分', 'Rating'], rating_count: ['评价数', 'Rating count'], badge: ['角标', 'Badge'],
  featured: ['精选', 'Featured'], date: ['日期', 'Date'], discount: ['折扣', 'Discount'],
  sale_price: ['促销价', 'Sale price'], availability: ['库存', 'Availability'], campaign: ['联盟计划', 'Campaign'],
  impact_id: ['Impact ID', 'Impact ID'], replacement_slug: ['替换 slug', 'Replacement slug'],
  sourceUrl: ['来源链接', 'Source URL'], sourceImage: ['来源图片', 'Source image'],
  originalName: ['原站标题', 'Original name'], noticeChannel: ['购买渠道名称', 'Notice channel'],
  legacySlugs: ['旧 slug', 'Legacy slugs'], _file: ['来源文件', 'Source file'],
};
function productLabel(key) {
  const v = PRODUCT_LABELS[key];
  return v ? (lang === 'en' ? v[1] : v[0]) : key;
}
const PRODUCT_LONG_KEYS = new Set(['description', 'shortDescription', 'summary', 'short', 'features', 'specs', 'pros', 'cons', 'detailBlocks', 'images', 'gallery']);
const PRODUCT_META_KEYS = ['slug', 'name', 'brand', 'platform', 'categories', 'price', 'regularPrice', 'currency', 'campaign', 'date', 'badge', 'featured', 'rating', 'rating_count'];
const PRODUCT_LINK_KEYS = ['officialUrl', 'officialLabel', 'affiliate_url', 'demoUrl', 'image', 'image_url', 'sourceImage', 'sourceUrl'];
const PRODUCT_CONTENT_KEYS = ['short', 'summary', 'description', 'shortDescription', 'features', 'specs', 'pros', 'cons', 'detailBlocks'];

async function renderProducts(box, data, fieldDefs) {
  let rows = (data.products || []).map((p) => ({ ...p }));
  const defs = (fieldDefs || []).map((f) => typeof f === 'string' ? { key: f } : f);
  const nameKey = defs.find((f) => /name|title/i.test(f.key))?.key || 'name';
  const slugKey = defs.find((f) => /slug/i.test(f.key))?.key || 'slug';
  let query = '';
  let editing = null;
  let editIndex = -1;

  const isComplex = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const isObjArray = (v) => Array.isArray(v) && v.some((x) => x && typeof x === 'object');
  const valueText = (v) => Array.isArray(v) && !isObjArray(v) ? v.join(', ') : (v && typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v ?? ''));

  function drawList() {
    const q = query.trim().toLowerCase();
    const shown = q ? rows.filter((r) => Object.values(r).some((v) => valueText(v).toLowerCase().includes(q))) : rows;
    const info = paginate('products', shown);
    box.innerHTML = `
      <div class="toolbar">
        <input class="search" id="prod-search" placeholder="${t('search')}" value="${esc(query)}" />
        <button class="btn-mini" id="prod-import">${t('import')}</button>
        <button class="btn-mini" id="prod-import-file">${t('importFile')}</button>
        <input type="file" id="prod-file" accept=".csv,.txt,.json" style="display:none" />
        <button class="btn-mini primary" id="prod-add">+ ${t('addProduct')}</button>
        <button class="btn primary" id="prod-save" ${dirty ? '' : 'disabled'}>${t('saveAll')}</button>
        <span class="count">${shown.length} / ${rows.length}</span>
      </div>
      <div class="hint">${t('productHint')} · ${t('prodImportHint')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${esc(productLabel(nameKey))}</th><th>slug</th><th>${t('productPrice')}</th><th>${t('productFile')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((r) => {
        const idx = rows.indexOf(r);
        return `<tr data-idx="${idx}">
          <td><a class="row-name" href="${esc(adminFrontHref(`/products/${encodeURIComponent(String(r[slugKey] || ''))}`))}" target="_blank" rel="noopener" title="${esc(t('openFrontend'))}">${esc(r[nameKey] || r.slug || '—')}</a>
            <span class="row-sub">${esc(r.brand || r.platform || '')}</span></td>
          <td><code>${esc(r[slugKey] || '')}</code></td>
          <td>${esc(r.price || r.startPrice || '')}</td>
          <td class="sub nowrap">${esc(r._file || '')}</td>
          <td class="nowrap"><button class="btn-mini" data-edit="${idx}">${t('edit')}</button>
            <button class="btn-mini danger" data-del="${idx}">${t('delete')}</button></td>
        </tr>`;
      }).join('')}</tbody></table></div>
      ${pagerHtml('products', info, q ? t('filteredNote', { count: rows.length }) : '')}`;
    bindPager(box, 'products', drawList);
    const search = box.querySelector('#prod-search');
    search.addEventListener('input', () => { query = search.value; pageState.products = 1; const pos = search.selectionStart; drawList(); const s2 = box.querySelector('#prod-search'); s2.focus(); s2.setSelectionRange(pos, pos); });
    box.querySelector('#prod-import').addEventListener('click', () => {
      const text = prompt(t('prodImportHint'));
      if (text) importProducts(text);
    });
    box.querySelector('#prod-import-file').addEventListener('click', () => box.querySelector('#prod-file').click());
    box.querySelector('#prod-file').addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (f) importProducts(await f.text());
    });
    box.querySelector('#prod-add').addEventListener('click', () => {
      const row = {};
      for (const f of defs) row[f.key] = ['categories', 'legacySlugs', 'features', 'gallery', 'images', 'pros', 'cons', 'specs'].includes(f.key) ? [] : '';
      if (!('description' in row)) row.description = '';
      editing = row; editIndex = -1; drawEditor();
    });
    box.querySelector('#prod-save').addEventListener('click', save);
    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      editIndex = Number(b.dataset.edit);
      editing = { ...rows[editIndex] }; drawEditor();
    }));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      rows.splice(Number(b.dataset.del), 1); markDirty(); drawList();
    }));
  }

  async function importProducts(text) {
    if (!text.trim()) return;
    try {
      const r = await api('/api/admin/products/import', { method: 'POST', body: JSON.stringify({ text }) });
      rows = (await api('/api/admin/products')).products.map((x) => ({ ...x }));
      dirty = false;
      setSaveState(`${t('imported')} ${r.imported} · +${r.added} / ~${r.updated} · ${r.total}`, 'ok');
      drawList();
    } catch (e) { setSaveState(e.message, 'err'); }
  }

  function drawEditor() {
    const r = editing;
    const has = (k) => Object.prototype.hasOwnProperty.call(r, k);
    const brandKey = has('platform') ? 'platform' : (has('brand') ? 'brand' : null);
    const shortKey = has('short') ? 'short' : (has('summary') ? 'summary' : null);
    const descKey = has('description') ? 'description' : null;
    const imageKey = has('image') ? 'image' : (has('image_url') ? 'image_url' : null);
    const fields = [];
    const add = (key, label, opts = {}) => { if (key && has(key)) fields.push({ key, label, ...opts }); };
    add(slugKey, 'slug', { hint: t('slugTip') });
    add(brandKey, brandKey === 'platform' ? t('productPlatform') : t('productBrand'));
    add('price', t('productPrice'));
    add('categories', t('productCats'), { hint: t('toolCatsHint') });
    add('campaign', t('productCampaign'));
    add(imageKey, t('productImage'));
    add('officialUrl', t('productOfficialUrl'));
    add('affiliate_url', t('productAffUrl'));
    box.innerHTML = `
      <div class="detail-head">
        <button class="btn-mini" id="prod-back">← ${t('backList')}</button>
        ${editIndex < 0 ? '' : `<button class="btn-mini" id="prod-history">${t('history')}</button>`}
        <h2>${t('productDetail')}</h2>
        <span class="badge">${esc(r[nameKey] || r[slugKey] || t('add'))}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="prod-apply">${t('save')}</button>
      </div>
      <div class="art-grid">
        <div class="art-main">
          <div class="card">
            <div class="art-fields">
              <div class="art-field"><label>${t('productName')}</label><input data-pk="${esc(nameKey)}" value="${esc(r[nameKey] || '')}" /></div>
              ${shortKey ? `<div class="art-field"><label>${t('productShort')}</label><textarea data-pk="${esc(shortKey)}" rows="3">${esc(r[shortKey] || '')}</textarea></div>` : ''}
              ${descKey ? `<div class="art-field"><label>${t('productDescription')}</label><textarea data-pk="${esc(descKey)}" rows="14">${esc(r[descKey] || '')}</textarea></div>` : ''}
            </div>
          </div>
        </div>
        <aside class="art-side">
          <div class="card">
            <div class="section-title">${t('productMain')}</div>
            <div class="art-fields">${fields.map((f) => `<div class="art-field"><label>${f.label}</label>
              ${Array.isArray(r[f.key])
                ? `<input data-pk="${esc(f.key)}" ${/^image(_url)?$/.test(f.key) ? 'data-media-input' : ''} value="${esc((r[f.key] || []).join(', '))}" />`
                : `<input data-pk="${esc(f.key)}" ${/^image(_url)?$/.test(f.key) ? 'data-media-input' : ''} value="${esc(r[f.key] ?? '')}" />`}
              ${f.hint ? `<div class="field-hint">${f.hint}</div>` : ''}</div>`).join('')}
            ${has('_file') ? `<div class="art-field"><label>${t('productFile')}</label><input value="${esc(r._file)}" readonly /></div>` : ''}
            </div>
          </div>
          <div class="hint" style="margin-top:14px">${esc(t('productKeepHint'))}</div>
        </aside>
      </div>`;
    bindMediaPickers(box);
    const hist = box.querySelector('#prod-history');
    if (hist) hist.addEventListener('click', () => {
      const slug = String(r[slugKey] || '');
      openHistory({ type: 'products', slug, currentText: JSON.stringify(r, null, 2), onRestored: async () => {
        rows = (await api('/api/admin/products')).products.map((x) => ({ ...x })); editing = null; drawList();
      } });
    });
    box.querySelector('#prod-back').addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      dirty = false; editing = null; drawList();
    });
    const apply = () => {
      box.querySelectorAll('[data-pk]').forEach((inp) => {
        const k = inp.dataset.pk;
        if (Array.isArray(r[k])) r[k] = inp.value.split(',').map((x) => x.trim()).filter(Boolean);
        else r[k] = inp.value;
      });
      if (!String(r[slugKey] || '').trim()) { setSaveState(t('emptyProductSlug'), 'err'); return; }
      if (editIndex >= 0) rows[editIndex] = { ...r }; else rows.push({ ...r });
      editing = null; markDirty();
      save(true);
    };
    box.querySelector('#prod-apply').addEventListener('click', apply);
  }
  function markDirty() { dirty = true; setSaveState(t('unsaved'), 'warn'); }
  async function save(backToList = false) {
    for (const r of rows) {
      if (!String(r[slugKey] || '').trim()) { setSaveState(t('emptyProductSlug'), 'err'); return; }
    }
    setSaveState(t('saving'), '');
    try {
      await api('/api/admin/products', { method: 'PUT', body: JSON.stringify({ products: rows }) });
      dirty = false;
      setSaveState(t('productSaved'), 'ok');
      if (backToList) drawList();
      else {
        const btn = box.querySelector('#prod-save'); if (btn) btn.disabled = true;
        const fresh = await api('/api/admin/products');
        rows = (fresh.products || []).map((p) => ({ ...p }));
      }
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  drawList();
}

// ---------------- 联盟链接 ----------------

async function renderLinks(box, data) {
  let rows = Object.entries(data.links).map(([slug, v]) => ({
    slug, title: v.title || '', note: v.note || '', url: v.url || '', _orig: slug, _slugTouched: true,
  }));
  const clicks = data.clicks || {};
  let query = '';
  const clickCount = (slug) => Number(clicks[slug] ?? clicks[String(slug).replace(/[^a-zA-Z0-9]/g, '_')] ?? 0);
  const gotoPath = (slug) => '/goto/' + slug + '/';
  const gotoUrl = (slug) => location.origin + gotoPath(slug);
  const toRows = (d) => Object.entries(d.links || {}).map(([slug, v]) => ({
    slug, title: v.title || '', note: v.note || '', url: v.url || '', _orig: slug, _slugTouched: true,
  }));

  let editing = null;

  function draw() {
    const q = query.trim().toLowerCase();
    const shown = q ? rows.filter((r) => (r.slug + r.title + r.url + r.note).toLowerCase().includes(q)) : rows;
    const info = paginate('links', shown);
    box.innerHTML = `
      <div class="toolbar">
        <input class="search" id="link-search" placeholder="${t('search')}" value="${esc(query)}" />
        <button class="btn-mini" id="link-search-clear" ${query ? '' : 'hidden'}>${t('cancel')}</button>
        <button class="btn-mini" id="link-add">+ ${t('addLink')}</button>
        <button class="btn-mini" id="link-refresh">${t('refresh')}</button>
        <button class="btn-mini" id="link-export-json">${t('exportJson')}</button>
        <button class="btn-mini" id="link-export-csv">${t('exportCsv')}</button>
        <button class="btn primary" id="link-save" ${dirty ? '' : 'disabled'}>${t('saveAll')}</button>
        <span class="count">${shown.length} / ${rows.length}</span><span class="sub">${t('linkHint')}</span>
      </div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('title')}</th><th>${t('linkSlug')}</th><th>${t('clicks')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((r) => {
        const idx = rows.indexOf(r);
        return `<tr data-idx="${idx}">
          <td><span class="row-name">${esc(r.title || r.slug)}</span>
            <span class="row-sub">${esc(r.note || r.url || '')}</span></td>
          <td><code>${esc(gotoPath(r.slug || '—'))}</code>
            <button class="btn-mini" data-act="copy-path" title="${t('copyPath')}">${t('linkCopy')}</button></td>
          <td class="nowrap">${clickCount(r.slug)}</td>
          <td class="nowrap"><button class="btn-mini" data-edit="${idx}">${t('edit')}</button>
            <button class="btn-mini danger" data-del="${idx}">${t('delete')}</button></td>
        </tr>`;
      }).join('')}</tbody></table></div>
      ${pagerHtml('links', info, query ? t('filteredNote', { count: rows.length }) : '')}
      <div class="card" style="padding:14px;margin-top:14px">
        <div class="toolbar"><strong>${t('import')}</strong><span class="sub">${t('importHint')}</span></div>
        <textarea id="link-io" class="import-box" placeholder="shopify,https://shopify.pxf.io/Vye0EO,Shopify,首页 Hero"></textarea>
        <div class="toolbar">
          <input type="file" id="link-io-file" accept=".csv,.json,.txt" hidden />
          <select id="link-io-format"><option value="csv">CSV</option><option value="json">JSON</option></select>
          <button class="btn-mini" id="link-io-file-btn">${t('importFromFile')}</button>
          <button class="btn-mini primary" id="link-io-import">${t('import')}</button>
        </div>
      </div>`;
    bind();
  }
  function drawEditor() {
    const r = editing;
    box.innerHTML = `
      <div class="detail-head">
        <button class="btn-mini" id="link-back">← ${t('backList')}</button>
        <h2>${r._orig ? t('edit') : t('addLink')}</h2>
        <span class="badge">${esc(r.slug || '')}</span>
        <span class="spacer"></span>
        <button class="btn primary" id="link-apply">${t('save')}</button>
      </div>
      <div class="card art-fields">
        <div class="art-field"><label>${t('title')}</label><input data-lf="title" value="${esc(r.title)}" /></div>
        <div class="art-field"><label>${t('linkSlug')}</label><input data-lf="slug" value="${esc(r.slug)}" />
          <div class="goto-cell"><code>${esc(gotoPath(r.slug || '—'))}</code>
          <button class="btn-mini" id="link-copy-path">${t('linkCopy')}</button>
          <button class="btn-mini" id="link-gen-slug">${t('genSlug')}</button></div></div>
        <div class="art-field"><label>${t('url')}</label><input data-lf="url" value="${esc(r.url)}" /></div>
        <div class="art-field"><label>${t('note')}</label><input data-lf="note" value="${esc(r.note)}" /></div>
        <div class="toolbar" style="margin-top:14px">
          <button class="btn primary" id="link-apply2">${t('save')}</button>
          <button class="btn-mini" id="link-copy-url">${t('copyUrl')}</button>
        </div>
      </div>`;
    box.querySelectorAll('[data-lf]').forEach((inp) => inp.addEventListener('input', () => {
      r[inp.dataset.lf] = inp.value;
      if (inp.dataset.lf === 'title' && !r._slugTouched) r.slug = slugify(inp.value);
    }));
    box.querySelector('#link-gen-slug').addEventListener('click', () => {
      r.slug = slugify(r.title); r._slugTouched = true; drawEditor();
    });
    box.querySelector('#link-copy-path').addEventListener('click', () => copyText(gotoPath(r.slug)));
    box.querySelector('#link-copy-url').addEventListener('click', () => copyText(gotoUrl(r.slug)));
    box.querySelector('#link-back').addEventListener('click', () => {
      if (dirty && !confirm(t('discardLeave'))) return;
      editing = null; draw();
    });
    const applyLink = () => {
      if (!r.slug.trim()) { setSaveState(t('emptyLinkSlug'), 'err'); return; }
      if (!/^[a-zA-Z0-9_-]+$/.test(r.slug)) { setSaveState(t('linkSlugBad'), 'err'); return; }
      if (!/^https?:\/\//i.test(r.url)) { setSaveState(t('linkUrlBad'), 'err'); return; }
      const at = rows.findIndex((x) => x === editing || (r._orig && x.slug === r._orig));
      if (at >= 0) rows[at] = { ...r }; else rows.push({ ...r });
      editing = null; markDirty(); draw();
    };
    box.querySelector('#link-apply').addEventListener('click', applyLink);
    box.querySelector('#link-apply2').addEventListener('click', applyLink);
  }
  function bind() {
    const search = box.querySelector('#link-search');
    search.addEventListener('input', () => {
      query = search.value; box.querySelector('#link-search-clear').hidden = !query;
      pageState.links = 1;
      const pos = search.selectionStart;
      draw();
      const s2 = box.querySelector('#link-search'); s2.focus(); s2.setSelectionRange(pos, pos);
    });
    box.querySelector('#link-search-clear').addEventListener('click', () => {
      query = ''; pageState.links = 1; draw(); box.querySelector('#link-search').focus();
    });
    box.querySelector('#link-add').addEventListener('click', () => {
      editing = { slug: '', title: '', note: '', url: '', _orig: '', _slugTouched: false }; drawEditor();
    });
    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      editing = { ...rows[Number(b.dataset.edit)] }; drawEditor();
    }));
    box.querySelector('#link-refresh').addEventListener('click', async () => {
      try { rows = toRows(await api('/api/admin/links')); query = ''; dirty = false; setSaveState(''); draw(); }
      catch (e) { setSaveState(e.message, 'err'); }
    });
    box.querySelector('#link-export-json').addEventListener('click', () => {
      const obj = {};
      for (const r of rows) if (r.slug) obj[r.slug] = { title: r.title || r.slug, note: r.note || '', url: r.url || '' };
      downloadText('goto-links.json', JSON.stringify(obj, null, 2), 'application/json');
    });
    box.querySelector('#link-export-csv').addEventListener('click', () => {
      const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
      const lines = ['title,slug,url,note'];
      for (const r of [...rows].filter((x) => x.slug).sort((a, b) => (a.slug < b.slug ? -1 : 1))) {
        lines.push([q(r.title || r.slug), q(r.slug), q(r.url || ''), q(r.note || '')].join(','));
      }
      downloadText('goto-links.csv', '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    });
    box.querySelector('#link-save').addEventListener('click', save);
    box.querySelectorAll('[data-act="copy-path"]').forEach((b) => b.addEventListener('click', () => {
      copyText(gotoPath(rows[Number(b.closest('tr').dataset.idx)].slug));
    }));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      rows.splice(Number(b.dataset.del), 1); markDirty(); draw();
    }));
    bindPager(box, 'links', draw);
    box.querySelector('#link-io-file-btn').addEventListener('click', () => box.querySelector('#link-io-file').click());
    box.querySelector('#link-io-file').addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const text = await f.text();
      box.querySelector('#link-io').value = text.replace(/^\uFEFF/, '').trim();
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      box.querySelector('#link-io-format').value = ext === 'json' ? 'json' : 'csv';
      e.target.value = '';
      await doImport();
    });
    box.querySelector('#link-io-import').addEventListener('click', doImport);
  }
  async function doImport() {
    const text = box.querySelector('#link-io').value.trim();
    if (!text) return;
    const format = box.querySelector('#link-io-format').value;
    try {
      const res = await api('/api/admin/links/import', { method: 'POST', body: JSON.stringify({ text, format }) });
      rows = toRows(await api('/api/admin/links'));
      query = ''; dirty = false;
      box.querySelector('#link-io').value = '';
      setSaveState(t('imported') + ' ' + res.imported, 'ok');
      draw();
    } catch (e) { setSaveState(e.message, 'err'); }
  }
  function markDirty() { dirty = true; setSaveState(t('unsaved'), 'warn'); }
  async function save() {
    const obj = {};
    const seen = new Set();
    for (const r of rows) {
      const slug = String(r.slug || '').trim();
      if (!slug) { setSaveState(t('emptyLinkSlug'), 'err'); return; }
      if (!/^[a-zA-Z0-9_-]+$/.test(slug)) { setSaveState(t('linkSlugBad'), 'err'); return; }
      if (seen.has(slug)) { setSaveState(t('linkSlugDup', { slug }), 'err'); return; }
      const url = String(r.url || '').trim();
      if (!/^https?:\/\//i.test(url)) { setSaveState(t('linkUrlBad'), 'err'); return; }
      seen.add(slug);
      obj[slug] = { title: String(r.title || '').trim() || slug, note: String(r.note || '').trim(), url };
    }
    // 改了 slug 的旧记录要删掉，否则会多出一条
    for (const r of rows) {
      if (r._orig && r._orig !== String(r.slug || '').trim() && !seen.has(r._orig)) delete obj[r._orig];
    }
    async function submit(force) {
      setSaveState(t('saving'), '');
      const res = await api('/api/admin/links', { method: 'PUT', body: JSON.stringify({ links: obj, force }) });
      for (const r of rows) r._orig = String(r.slug || '').trim();
      dirty = false;
      setSaveState(t('saved') + ' · ' + res.count, 'ok');
      box.querySelector('#link-save').disabled = true;
    }
    try {
      await submit(false);
    } catch (e) {
      if (e.status === 409 && e.data?.before != null && e.data?.after != null
        && confirm(t('dropConfirm', { before: e.data.before, after: e.data.after }))) {
        try { await submit(true); } catch (e2) { setSaveState(e2.message, 'err'); }
      } else { setSaveState(e.message, 'err'); }
    }
  }
  draw();
}

// ---------------- 跳转规则 ----------------

async function renderRedirects(box, data) {
  // _orig 记住落盘时的来源路径：改了 from 再保存，要先把旧规则删掉，否则会多出一条
  let rules = data.redirects.map((r) => ({ ...r, _orig: r.from }));
  function draw() {
    const info = paginate('rd', rules);
    box.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="section-title">${t('addRedirect')}<span class="sub">${t('redirectHint')}</span></div>
        <div class="art-fields form-grid">
          <div class="art-field"><label>${t('from')}</label><input id="rd-from" placeholder="/old-path/" /></div>
          <div class="art-field"><label>${t('to')}</label><input id="rd-to" placeholder="https://... /new-path" /></div>
          <div class="art-field"><label>${t('code')}</label><select id="rd-code" style="width:100%;box-sizing:border-box;border:1px solid var(--border);border-radius:6px;padding:7px 10px;font:inherit;font-size:13px"><option>301</option><option>302</option></select></div>
        </div>
        <div class="form-actions">
          <button class="btn primary" id="red-add">+ ${t('addRedirect')}</button>
          <button class="btn-mini" id="red-refresh">${t('refresh')}</button>
        </div>
      </div>
      <div class="toolbar"><span class="count">${info.count}</span></div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('from')}</th><th>${t('to')}</th><th>${t('code')}</th><th>${t('hits')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((r) => {
        const idx = rules.indexOf(r);
        return `<tr data-idx="${idx}">
          <td><span class="row-name">${esc(r.from)}</span></td>
          <td class="sub">${esc(r.to)}</td>
          <td>${r.code}</td>
          <td class="nowrap"><span class="status">${r.hits}</span></td>
          <td class="nowrap"><button class="btn-mini" data-edit="${idx}">${t('edit')}</button>
            <button class="btn-mini danger" data-del="${idx}">${t('delete')}</button></td>
        </tr>`;
      }).join('')}</tbody></table></div>
      ${pagerHtml('rd', info)}`;
    box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => drawRedirectEditor(rules[Number(b.dataset.edit)])));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      const idx = Number(b.dataset.del);
      const r = rules[idx];
      if (!confirm(`${t('delete')} ${r.from || '—'}?`)) return;
      try {
        // 新增但没保存过的行，_orig 为空，直接本地移除
        if (r._orig) await api('/api/admin/redirects', { method: 'DELETE', body: JSON.stringify({ from: r._orig }) });
        rules.splice(idx, 1);
        setSaveState(t('saved'), 'ok');
        draw();
      } catch (e) { setSaveState(e.message, 'err'); }
    }));
    box.querySelector('#red-add').addEventListener('click', async () => {
      const from = box.querySelector('#rd-from').value.trim();
      const to = box.querySelector('#rd-to').value.trim();
      const code = Number(box.querySelector('#rd-code').value) || 301;
      if (!from.startsWith('/')) { setSaveState(t('redirectFromBad'), 'err'); return; }
      if (!to) { setSaveState(t('redirectToRequired'), 'err'); return; }
      try {
        setSaveState(t('saving'), '');
        const res = await api('/api/admin/redirects', { method: 'PUT', body: JSON.stringify({ from, to, code }) });
        rules.push({ ...res.rule, _orig: res.rule.from });
        box.querySelector('#rd-from').value = ''; box.querySelector('#rd-to').value = '';
        pageState.rd = 1;
        setSaveState(t('saved'), 'ok'); draw();
      } catch (e) { setSaveState(e.message, 'err'); }
    });
    box.querySelector('#red-refresh').addEventListener('click', async () => {
      try {
        rules = (await api('/api/admin/redirects')).redirects.map((r) => ({ ...r, _orig: r.from }));
        setSaveState(''); draw();
      } catch (e) { setSaveState(e.message, 'err'); }
    });
    bindPager(box, 'rd', draw);
  }
  function drawRedirectEditor(r) {
    box.innerHTML = `
      <div class="detail-head"><button class="btn-mini" id="rd-back">← ${t('backList')}</button>
        <h2>${esc(r.from)}</h2>
        <span class="spacer"></span>
        <button class="btn primary" id="rdf-save">${t('save')}</button></div>
      <div class="card">
        <div class="art-fields form-grid">
          <div class="art-field"><label>${t('from')}</label><input id="rdf-from" value="${esc(r.from)}" /></div>
          <div class="art-field"><label>${t('to')}</label><input id="rdf-to" value="${esc(r.to)}" /></div>
          <div class="art-field"><label>${t('code')}</label><select id="rdf-code"><option ${r.code == 301 ? 'selected' : ''}>301</option><option ${r.code == 302 ? 'selected' : ''}>302</option></select></div>
          <div class="art-field"><label>${t('hits')}</label><input value="${r.hits}" disabled /></div>
        </div>
      </div>`;
    box.querySelector('#rd-back').addEventListener('click', draw);
    box.querySelector('#rdf-save').addEventListener('click', async () => {
      const from = box.querySelector('#rdf-from').value.trim();
      const to = box.querySelector('#rdf-to').value.trim();
      const code = Number(box.querySelector('#rdf-code').value) || 301;
      if (!from.startsWith('/')) { setSaveState(t('redirectFromBad'), 'err'); return; }
      if (!to) { setSaveState(t('redirectToRequired'), 'err'); return; }
      try {
        setSaveState(t('saving'), '');
        if (r._orig && r._orig !== from) await api('/api/admin/redirects', { method: 'DELETE', body: JSON.stringify({ from: r._orig }) });
        const res = await api('/api/admin/redirects', { method: 'PUT', body: JSON.stringify({ from, to, code }) });
        Object.assign(r, res.rule, { _orig: res.rule.from });
        setSaveState(t('saved'), 'ok'); draw();
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }
  draw();
}

// ---------------- D1 留言（HouseScenery 联系表单落库）----------------
async function renderMessages(box, data) {
  let rows = (data.messages || []).slice();
  let status = 'all';
  const filters = [['all', 'statusAll'], ['new', 'statusNew'], ['read', 'statusRead'], ['spam', 'statusSpam']];

  async function reload() {
    rows = (await api('/api/admin/messages?status=' + encodeURIComponent(status))).messages || [];
  }
  function draw() {
    const info = paginate('msg', rows);
    box.innerHTML = `
      <div class="toolbar">
        ${filters.map(([key, label]) => `<button class="chip ${status === key ? 'active' : ''}" data-msg-status="${key}">${t(label)}</button>`).join('')}
        <button class="btn-mini" id="msg-refresh">${t('refresh')}</button><span class="count">${info.count}</span>
      </div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('who')}</th><th>${t('email')}</th><th>${t('message')}</th><th>${t('date')}</th><th>${t('status')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.length ? info.slice.map((r) => {
        const i = rows.indexOf(r);
        return `<tr>
          <td class="nowrap">${esc(r.name || '-')}</td><td>${esc(r.email)}</td>
          <td>${esc(String(r.content || '').slice(0, 400))}</td>
          <td class="nowrap">${esc(String(r.created || '').slice(0, 16).replace('T', ' '))}</td>
          <td>${esc(r.status)}</td>
          <td class="nowrap">
            ${r.status === 'read'
              ? `<button class="btn-mini" data-msg-act="new" data-i="${i}">${t('markUnread')}</button>`
              : `<button class="btn-mini" data-msg-act="read" data-i="${i}">${t('markRead')}</button>`}
            ${r.status !== 'spam' ? `<button class="btn-mini" data-msg-act="spam" data-i="${i}">${t('spam')}</button>` : ''}
            <button class="btn-mini danger" data-msg-act="delete" data-i="${i}">${t('delete')}</button>
          </td></tr>`;
      }).join('') : `<tr><td colspan="6" class="empty">${t('noMessages')}</td></tr>`}</tbody></table></div>
      ${pagerHtml('msg', info)}`;
    box.querySelectorAll('[data-msg-status]').forEach((b) => b.addEventListener('click', async () => {
      status = b.dataset.msgStatus;
      try { await reload(); setSaveState(''); draw(); }
      catch (e) { setSaveState(e.message, 'err'); }
    }));
    box.querySelectorAll('[data-msg-act]').forEach((b) => b.addEventListener('click', async () => {
      const r = rows[Number(b.dataset.i)];
      if (!r) return;
      const action = b.dataset.msgAct;
      if (action === 'delete' && !confirm(t('msgDeleteConfirm'))) return;
      try {
        await api('/api/admin/messages', { method: 'POST', body: JSON.stringify({ id: r.id, action }) });
        setSaveState(t('saved'), 'ok');
        await reload(); draw();
      } catch (e) { setSaveState(e.message, 'err'); }
    }));
    box.querySelector('#msg-refresh').addEventListener('click', async () => {
      try { await reload(); setSaveState(''); draw(); }
      catch (e) { setSaveState(e.message, 'err'); }
    });
    bindPager(box, 'msg', draw);
  }
  draw();
}

/** D1 点赞 / 点击：只读统计，直接读 D1，不经 Worker */
async function renderD1Stats(box, data, kind) {
  const field = kind === 'likes' ? 'likes' : 'clicks';
  // data[field] 是接口返回的数组名；行里的数值字段 likes 用 likes、clicks 用 hits
  const valueKey = kind === 'likes' ? 'likes' : 'hits';
  let rows = (data[field] || []).slice();
  function draw() {
    const info = paginate(kind, rows);
    const isLikes = kind === 'likes';
    box.innerHTML = `
      <div class="toolbar"><button class="btn-mini" id="${kind}-refresh">${t('refresh')}</button>
        <span class="count">${info.count}</span></div>
      <div class="hint">${t('statsReadOnlyHint')}</div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('linkSlug')}</th><th>${isLikes ? t('count') : t('hits')}</th>
        ${isLikes ? '' : `<th>${t('last')}</th>`}
      </tr></thead><tbody>${info.slice.length ? info.slice.map((r) => `<tr>
        <td>${esc(r.slug)}</td><td>${Number(r[valueKey]) || 0}</td>
        ${isLikes ? '' : `<td class="nowrap">${esc(String(r.updated || '').slice(0, 16).replace('T', ' '))}</td>`}
      </tr>`).join('') : `<tr><td colspan="${isLikes ? 2 : 3}" class="empty">${t('noStats')}</td></tr>`}</tbody></table></div>
      ${pagerHtml(kind, info)}`;
    box.querySelector(`#${kind}-refresh`).addEventListener('click', async () => {
      try { rows = (await api('/api/admin/' + kind))[field] || []; setSaveState(''); draw(); }
      catch (e) { setSaveState(e.message, 'err'); }
    });
    bindPager(box, kind, draw);
  }
  draw();
}

// ---------------- 404 记录 ----------------

async function renderNotFounds(box, data) {
  let items = data.notfounds.slice();
  function draw() {
    const info = paginate('nf', items);
    box.innerHTML = `
      <div class="toolbar"><button class="btn-mini" id="nf-clear">${t('clearOld')}</button>
        <button class="btn-mini" id="nf-refresh">${t('refresh')}</button><span class="count">${info.count}</span></div>
      <div class="card"><table class="data-table"><thead><tr>
        <th>${t('path')}</th><th>${t('count')}</th><th>${t('last')}</th><th>${t('actions')}</th>
      </tr></thead><tbody>${info.slice.map((r) => {
        const idx = items.indexOf(r);
        return `<tr><td><a href="${esc(r.path)}" target="_blank" rel="noopener">${esc(r.path)}</a></td>
          <td>${r.count}</td><td class="nowrap">${esc(String(r.last || '').slice(0, 16).replace('T', ' '))}</td>
          <td class="nowrap"><button class="btn-mini" data-rd="${idx}">${t('toRedirect')}</button>
          <button class="btn-mini danger" data-del="${idx}">${t('delete')}</button></td></tr>`;
      }).join('')}</tbody></table></div>
      ${pagerHtml('nf', info)}`;
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      const r = items[Number(b.dataset.del)];
      try {
        await api('/api/admin/notfounds', { method: 'POST', body: JSON.stringify({ path: r.path }) });
        items.splice(Number(b.dataset.del), 1);
        setSaveState(t('saved'), 'ok');
        draw();
      } catch (e) { setSaveState(e.message, 'err'); }
    }));
    box.querySelectorAll('[data-rd]').forEach((b) => b.addEventListener('click', async () => {
      const r = items[Number(b.dataset.rd)];
      const to = prompt(t('redirectPrompt', { path: r.path }));
      if (!to) return;
      try {
        await api('/api/admin/redirects', { method: 'PUT', body: JSON.stringify({ from: r.path, to, code: 301 }) });
        await api('/api/admin/notfounds', { method: 'POST', body: JSON.stringify({ path: r.path }) });
        items.splice(Number(b.dataset.rd), 1);
        setSaveState(t('saved'), 'ok');
        draw();
      } catch (e) { setSaveState(e.message, 'err'); }
    }));
    box.querySelector('#nf-refresh').addEventListener('click', async () => {
      try { items = (await api('/api/admin/notfounds')).notfounds; setSaveState(''); draw(); }
      catch (e) { setSaveState(e.message, 'err'); }
    });
    box.querySelector('#nf-clear').addEventListener('click', async () => {
      const cutoff = Date.now() - 180 * 86400000;
      const oldCount = items.filter((n) => {
        const ts = new Date(n.last).getTime();
        return Number.isFinite(ts) && ts < cutoff;
      }).length;
      if (!oldCount) { setSaveState(t('noOldRecords'), 'ok'); return; }
      if (!confirm(t('clearOldCountConfirm', { count: oldCount }))) return;
      try {
        const res = await api('/api/admin/notfounds', { method: 'POST', body: JSON.stringify({ action: 'clear-old', days: 180 }) });
        setSaveState(t('saved') + ' · -' + res.removed, 'ok');
        items = (await api('/api/admin/notfounds')).notfounds;
        draw();
      } catch (e) { setSaveState(e.message, 'err'); }
    });
    bindPager(box, 'nf', draw);
  }
  draw();
}

/** 代码统计：统计脚本 / 头部代码 / 底部脚本，按 Tab 编辑 data/code.json */
function renderCodes(box, item, data) {
  const saved = { ...(data.values || {}) };
  let values = { ...saved };
  const defs = (item.tabs || []).length ? item.tabs : [
    { key: 'statsCode', name: '统计脚本', nameEn: 'Tracking scripts' },
    { key: 'headCode', name: '头部代码', nameEn: 'Head code' },
    { key: 'bodyCode', name: '底部脚本', nameEn: 'Body scripts' },
    { key: 'visitsAdmin', name: '统计清理', nameEn: 'Stats cleanup' },
  ];
  let tab = defs[0].key;
  let isDirty = false;
  const hintFor = (key) => ({
    statsCode: t('codeStatsHint'), headCode: t('codeHeadHint'), bodyCode: t('codeBodyHint'),
  }[key] || '');
  const labelFor = (def) => pick(def, 'nameEn', 'name') || def.key;

  function draw() {
    const def = defs.find((x) => x.key === tab) || defs[0];
    const isVisits = def.key === 'visitsAdmin';
    box.innerHTML = `
      <div class="toolbar">${defs.map((x) => `<button class="chip ${x.key === tab ? 'active' : ''}" data-code-tab="${esc(x.key)}">${esc(labelFor(x))}</button>`).join('')}</div>
      ${isVisits
        ? `<div class="card codes-visits"><h3>${esc(t('visits'))}</h3>
            <div class="toolbar" style="margin:0 0 8px"><button class="btn" id="visits-clear">${esc(t('visitClear'))}</button></div>
            <div class="field-hint">${esc(t('visitClearHint'))}</div>
            <div id="codes-ips" style="margin-top:18px"></div>
          </div>`
        : `<div class="card"><div class="art-field">
            <label>${esc(labelFor(def))}</label>
            <textarea data-code="${esc(tab)}" rows="16" spellcheck="false">${esc(values[tab] || '')}</textarea>
            <div class="field-hint">${esc(hintFor(tab))}</div>
          </div></div>
          <div class="toolbar" style="margin-top:14px"><button class="btn primary" id="codes-save">${t('save')}</button></div>`}`;
    box.querySelectorAll('[data-code-tab]').forEach((b) => b.addEventListener('click', () => {
      if (isDirty && !confirm(t('discardLeave'))) return;
      if (isDirty) values = { ...saved };
      isDirty = false; tab = b.dataset.codeTab; draw();
    }));
    if (isVisits) {
      box.querySelector('#visits-clear')?.addEventListener('click', () => clearVisitStats(draw));
      renderAdminIps(box.querySelector('#codes-ips'));
      return;
    }
    box.querySelector('[data-code]').addEventListener('input', (e) => {
      values[e.target.dataset.code] = e.target.value;
      isDirty = true; setSaveState(t('unsaved'), 'warn');
    });
    document.getElementById('codes-save').addEventListener('click', async () => {
      try {
        setSaveState(t('saving'), '');
        const r = await api('/api/admin/codes', { method: 'PUT', body: JSON.stringify({ values }) });
        Object.assign(saved, r.values || values);
        values = { ...saved }; isDirty = false; setSaveState(t('codeSaved'), 'ok');
      } catch (e) { setSaveState(e.message, 'err'); }
    });
  }
  draw();
}

// ---------------- 版本更新提示 ----------------

function renderVersionBadge() {
  const v = String(session?.version || '');
  elSidebarVersion.innerHTML = `Intence v${esc(v)}${updateInfo?.available ? `<span class="version-dot" title="${esc(t('updateAvailable'))}"></span>` : ''}`;
}

function renderUpdateBanner(el) {
  if (!el) return;
  if (!updateInfo?.available) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.innerHTML = `<div class="update-banner">
    <span class="update-banner-dot"></span>
    <span>${esc(t('updateAvailable'))} · <strong>v${esc(updateInfo.latest)}</strong></span>
    <button class="btn-mini primary" id="ov-update-open">${esc(t('updateView'))}</button>
  </div>`;
  el.querySelector('#ov-update-open').addEventListener('click', openUpdateModal);
}

async function checkUpdates(force = false) {
  if (session?.user?.role !== 'admin') return;
  try {
    updateInfo = await api('/api/admin/update/check' + (force ? '?force=1' : ''));
  } catch (e) {
    updateInfo = { available: false, error: e.message, current: session.version, latest: '', body: '', url: '', publishedAt: '' };
  }
  renderVersionBadge();
  renderUpdateBanner(document.getElementById('ov-update'));
  return updateInfo;
}

/** 命令里只允许安全字符，避免把 Release tag 直接拼进 shell */
function upgradeCommand(u) {
  const tag = String(u?.tag || '').replace(/[^0-9A-Za-z._-]/g, '');
  return `bash /var/www/qingsongb2c/Intence/shared/self-update.sh --yes ${tag}`.trim();
}

function openUpdateModal() {
  if (session?.user?.role !== 'admin') return;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal update-modal">
    <div class="modal-head"><strong>${esc(t('updateCheck'))}</strong><button class="btn-mini" data-uclose>✕</button></div>
    <div class="update-body" data-ubody><div class="empty">${esc(t('loading'))}</div></div>
    <div class="modal-foot">
      <button class="btn-mini" data-urecheck>${esc(t('updateForce'))}</button>
      <button class="btn-mini primary" data-uopen hidden>${esc(t('updateOpenRelease'))}</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);
  const body = overlay.querySelector('[data-ubody]');
  let settings = { autoUpdate: false };
  let channel = { installed: false, running: false, status: null, request: null, log: '' };
  let upgrading = false;
  let pollTimer = null;
  let pollId = '';
  let pollStart = 0;

  function stopPoll() { if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; } }
  function close() { stopPoll(); overlay.remove(); document.removeEventListener('keydown', onKey); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  document.addEventListener('keydown', onKey);
  overlay.querySelector('[data-uclose]').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

  /** 轮询期间的进度视图：排队 / 执行中 / 服务重启中 / 成功 / 失败 */
  function showPhase(kind, text, st) {
    const fromTo = st && (st.from || st.to) ? t('updateFromTo', { from: st.from || '?', to: st.to || '?' }) : '';
    const log = st?.log ? `<pre class="update-log">${esc(st.log)}</pre>` : '';
    const spin = kind === 'success' || kind === 'failed' || kind === 'timeout' ? '' : '<span class="update-spin"></span>';
    const title = kind === 'success'
      ? t('updateApplyDone', { version: st?.to || updateInfo?.latest || '' })
      : kind === 'failed' ? t('updateApplyFailed', { error: '' }).replace(/[：:]\s*$/, '') : text;
    let extra = '';
    if (kind === 'success') {
      extra = `<button class="btn-mini primary" data-ureload>${esc(t('updateRefresh'))}</button>`;
    } else if (kind === 'failed') {
      extra = `<div class="hint error">${esc(text)}</div>
        ${st?.from ? `<div class="field-hint">${esc(t('updateRolledBack', { version: st.from }))}</div>` : ''}`;
    } else {
      extra = `<div class="hint">${esc(text)}</div>`;
    }
    body.innerHTML = `<div class="update-section update-progress">
      ${fromTo ? `<div class="update-meta"><div><span class="update-k">${esc(t('updateCurrent'))}</span><code>${esc(fromTo)}</code></div></div>` : ''}
      <div class="update-progress-head">${spin}<strong>${esc(title)}</strong></div>
      ${extra}${log}
    </div>`;
    body.querySelector('[data-ureload]')?.addEventListener('click', () => location.reload());
  }

  async function pollUpgrade() {
    pollTimer = null;
    const elapsed = Date.now() - pollStart;
    let st = null;
    try { st = await api('/api/admin/update/status'); } catch { st = null; }
    if (st) {
      channel = st;
      const s = st.status || null;
      if (s && s.state === 'success' && (!pollId || s.id === pollId)) return showPhase('success', '', s);
      if (s && s.state === 'failed' && (!pollId || s.id === pollId)) {
        return showPhase('failed', s.error || 'unknown', s);
      }
      if (s && s.state === 'running') showPhase('running', t('updateApplying'), s);
      // 排队阶段不要回放上一轮的日志，否则看起来像这次已经失败了
      else showPhase('queued', t('updateWaiting'), null);
    } else {
      // 服务正在切版本：接口短暂不可用属预期，继续等
      showPhase('restarting', t('updateRestarting'));
    }
    if (elapsed > 8 * 60 * 1000) return showPhase('timeout', t('updateFail'));
    pollTimer = setTimeout(pollUpgrade, 2500);
  }

  function draw() {
    if (upgrading) return;
    const u = updateInfo || {};
    const status = u.error
      ? `<div class="hint error">${esc(t('updateFail'))}：${esc(u.error)}</div>`
      : u.available
        ? `<div class="hint ok">${esc(t('updateAvailable'))} · v${esc(u.latest)}</div>`
        : `<div class="hint">${esc(t('updateUpToDate'))}</div>`;
    const canApply = Boolean(u.available && channel.installed);
    body.innerHTML = `
      <div class="update-meta">
        <div><span class="update-k">${esc(t('updateCurrent'))}</span><code>v${esc(session?.version || '')}</code></div>
        <div><span class="update-k">${esc(t('updateLatest'))}</span><code>${u.latest ? 'v' + esc(u.latest) : '—'}</code></div>
        ${u.publishedAt ? `<div><span class="update-k">${esc(t('updatePublished'))}</span><span>${esc(String(u.publishedAt).slice(0, 10))}</span></div>` : ''}
      </div>
      ${status}
      ${u.available ? `<div class="update-section">
        <h3>${esc(t('updateUpgradeTitle'))}</h3>
        ${canApply ? `<div class="update-apply"><button class="btn primary" data-uapply>${esc(t('updateApply'))}</button>
          <div class="field-hint">${esc(t('updateApplyHint'))}</div></div>` : ''}
        <div class="field-hint">${esc(canApply ? t('updateCmdHint') : t('updateChannelMissing'))}</div>
        <div class="slug-row"><input data-ucmd readonly value="${esc(upgradeCommand(u))}" /><button class="btn-mini" data-ucopy>${esc(t('copyUrl'))}</button></div>
      </div>` : ''}
      <div class="update-section">
        <h3>${esc(t('updateEntry'))}</h3>
        <div class="slug-row"><input data-uentry readonly value="${esc(session?.basePath ? session.basePath + '/' : '/')}" /><button class="btn-mini" data-uentrycopy>${esc(t('copyUrl'))}</button></div>
        <div class="field-hint">${esc(t('updateEntryHint'))}</div>
      </div>
      ${u.error ? '' : `<div class="update-section"><h3>${esc(t('updateNotes'))}</h3>${u.body ? renderMarkdown(u.body) : '<div class="field-hint">—</div>'}</div>`}
      <div class="update-section update-auto">
        <div class="art-checks"><label><input type="checkbox" data-auto ${settings.autoUpdate ? 'checked' : ''} /> ${esc(t('updateAuto'))}</label></div>
        <div class="field-hint">${esc(t('updateAutoHint'))}</div>
      </div>`;
    const openBtn = overlay.querySelector('[data-uopen]');
    openBtn.hidden = !u.url;
    openBtn.onclick = () => { if (u.url) window.open(u.url, '_blank', 'noopener'); };
    overlay.querySelector('[data-ucopy]')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      try {
        await navigator.clipboard.writeText(overlay.querySelector('[data-ucmd]').value);
        btn.textContent = t('copyDone');
        setTimeout(() => { btn.textContent = t('copyUrl'); }, 1200);
      } catch { /* 剪贴板不可用时保持原样 */ }
    });
    overlay.querySelector('[data-uentrycopy]')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      try {
        await navigator.clipboard.writeText(overlay.querySelector('[data-uentry]').value);
        btn.textContent = t('copyDone');
        setTimeout(() => { btn.textContent = t('copyUrl'); }, 1200);
      } catch { /* 剪贴板不可用时保持原样 */ }
    });
    overlay.querySelector('[data-auto]').addEventListener('change', async (e) => {
      try {
        settings = await api('/api/admin/update/settings', { method: 'PUT', body: JSON.stringify({ autoUpdate: e.target.checked }) });
        setSaveState(t('updateAutoSaved'), 'ok');
      } catch (err) {
        e.target.checked = !e.target.checked;
        setSaveState(err.message, 'err');
      }
    });
    const applyBtn = overlay.querySelector('[data-uapply]');
    if (applyBtn) applyBtn.addEventListener('click', async () => {
      const target = String(u.latest || '').trim();
      if (!target) return;
      if (!confirm(t('updateApplyConfirm', { version: target }))) return;
      upgrading = true;
      applyBtn.disabled = true;
      pollStart = Date.now();
      pollId = '';
      showPhase('queued', t('updateWaiting'));
      try {
        const r = await api('/api/admin/update/apply', { method: 'POST', body: JSON.stringify({ target }) });
        if (r?.error) throw new Error(r.error);
        pollId = r.id || '';
        stopPoll();
        pollTimer = setTimeout(pollUpgrade, 1200);
      } catch (e) {
        upgrading = false;
        draw();
        showPhase('failed', e.message);
      }
    });
  }

  draw();
  Promise.all([
    api('/api/admin/update/settings').catch(() => ({ autoUpdate: false })),
    api('/api/admin/update/status').catch(() => null),
  ]).then(([s, st]) => {
    if (s) settings = s;
    if (st) channel = st;
    // 打开时若上一次升级还在跑（页面刷新过），直接进进度视图继续轮询
    const stt = channel.status || null;
    if (channel.running || (channel.queued && stt && stt.state === 'running')) {
      upgrading = true;
      pollStart = Date.parse(stt?.startedAt || '') || Date.now();
      pollId = channel.request?.id || stt?.id || '';
      showPhase(stt?.state === 'running' ? 'running' : 'queued', t('updateWaiting'), stt);
      pollTimer = setTimeout(pollUpgrade, 1200);
    } else {
      draw();
    }
  });

  const recheck = overlay.querySelector('[data-urecheck]');
  recheck.addEventListener('click', async () => {
    if (upgrading) return;
    recheck.disabled = true;
    body.innerHTML = `<div class="empty">${esc(t('updateChecking'))}</div>`;
    await checkUpdates(true);
    draw();
    recheck.disabled = false;
  });
}

// ---------------- 启动 ----------------

function setLang(next) {
  lang = next;
  localStorage.setItem('intence-lang', lang);
  applyStaticI18n();
  renderProjectSelect();
  renderNav();
  refreshPendingCount();
  if (activeSlug) showItem(manifest.items.find((x) => x.slug === activeSlug));
}
document.querySelectorAll('.lang-btn').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
document.getElementById('login-form').addEventListener('submit', doLogin);
document.getElementById('login-token-toggle').addEventListener('click', () => {
  loginMode = loginMode === 'token' ? 'password' : 'token';
  applyLoginChrome();
  showLogin();
});
document.getElementById('overview-btn').addEventListener('click', () => { if (!dirty) renderOverview(); });
// 「当前项目」整块都可点回概览；里面的「概览」按钮自己已有处理，别重复触发
document.getElementById('project-card').addEventListener('click', (ev) => {
  if (ev.target.closest('#overview-btn') || ev.target.closest('select')) return;
  if (dirty && !confirm(t('discardLeave'))) return;
  renderOverview();
});
elLogout.addEventListener('click', doLogout);
elSidebarToggle.addEventListener('click', () => { localStorage.setItem(SIDEBAR_KEY, '1'); applySidebarState(); });
elSidebarReopen.addEventListener('click', () => { localStorage.removeItem(SIDEBAR_KEY); applySidebarState(); });
elSidebarVersion.addEventListener('click', openUpdateModal);

/** 侧栏菜单滚动条：平时透明，滚动或悬停时淡入浅色细条（样式见 #nav 的 scrollbar 规则） */
(function initNavScrollbar() {
  const nav = document.getElementById('nav');
  if (!nav) return;
  let timer = 0;
  nav.addEventListener('scroll', () => {
    nav.classList.add('is-scrolling');
    clearTimeout(timer);
    timer = setTimeout(() => nav.classList.remove('is-scrolling'), 900);
  }, { passive: true });
})();
elViewSite.addEventListener('click', () => {
  const url = currentProjectInfo?.siteUrl || '/';
  window.open(url, '_blank', 'noopener');
});
elProjectSelect.addEventListener('change', (e) => switchProject(e.target.value));
window.addEventListener('hashchange', () => {
  const slug = decodeURIComponent(location.hash.replace(/^#/, ''));
  if (slug && slug !== activeSlug && manifest.items.some((x) => x.slug === slug && x.enabled)) navigate(slug);
});

async function bootData() {
  // 概览与 manifest/project 并行取数；带 hash 直达其他面板时不预取，避免浪费一次请求
  const overviewP = location.hash ? null : api('/api/admin/overview').catch(() => null);
  try {
    [manifest, currentProjectInfo] = await Promise.all([
      api('/api/manifest'),
      api('/api/project'),
    ]);
    applyBrand(currentProjectInfo?.brand || null);
    renderProjectSelect();
    applyStaticI18n();
    renderNav();
    refreshPendingCount();
    const slug = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (slug && manifest.items.some((x) => x.slug === slug && x.enabled)) navigate(slug);
    else renderOverview(await overviewP);
  } catch (e) {
    if (e.message !== 'unauthorized') elNav.innerHTML = `<div class="hint error">${esc(e.message)}</div>`;
  }
}

(async function main() {
  try {
    session = await api('/api/session');
    authMode = session.authMode || (session.authRequired ? 'password' : 'none');
    // 有用户表默认用户名密码；只有 bootstrap 阶段先走 token
    loginMode = session.bootstrapRequired ? 'token' : 'password';
    if (!currentProject || !session.projects.some((p) => p.id === currentProject)) {
      currentProject = session.defaultProject || session.projects[0]?.id || '';
    }
    applyStaticI18n();
    elLogout.hidden = !session.authRequired;
    // 首次 token 登录即便已经 authenticated，也必须完成 bootstrap 才能用；
    // 但本机没启用登录时不必建管理员，匿名会话已经是 admin
    if (session.authRequired && session.bootstrapRequired) {
      loginMode = session.authenticated ? 'bootstrap' : 'token';
      const tk = loadAdminToken();
      if (tk) document.getElementById('login-token').value = tk;
      applyLoginChrome();
      showLogin();
      return;
    }
    if (session.authRequired && !session.authenticated) { showLogin(); return; }
    bootData();
    checkUpdates();
  } catch (e) {
    elNav.innerHTML = `<div class="hint error">${esc(e.message)}</div>`;
  }
})();
