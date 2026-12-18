// ==================== TOPICS ====================
// 话题定义。js/data.js 里每条句子用 "topic" 字段指向这里的 id。
// scene：在话题面板里归到哪一组，daily（日常生活）、business（职场商务）或 it（IT 大类）。
// IT 是大类，下面每个 id 是一段独立对话，播放时不会串到别的话题。
// icon：Remix Icon 类名。hue：话题主色的色相（0-360），用于图标和选中态。
// 顺序就是页面上的显示顺序。
const TOPICS = [
  { id: 'greetings', scene: 'daily', icon: 'ri-chat-smile-2-line', hue: 268, name: { zh: '寒暄问候', en: 'Greetings' } },
  { id: 'chat', scene: 'daily', icon: 'ri-question-answer-line', hue: 215, name: { zh: '随口闲聊', en: 'Small Talk' } },
  { id: 'travel', scene: 'daily', icon: 'ri-plane-line', hue: 188, name: { zh: '出行旅途', en: 'Travel' } },
  { id: 'accident', scene: 'daily', icon: 'ri-truck-line', hue: 8, name: { zh: '车祸新闻', en: 'Accident' } },
  { id: 'smoking', scene: 'daily', icon: 'ri-forbid-line', hue: 0, name: { zh: '北京禁烟', en: 'Smoking Ban' } },
  { id: 'entertainment', scene: 'daily', icon: 'ri-newspaper-line', hue: 64, name: { zh: '娱乐新闻', en: 'Entertainment News' } },
  { id: 'space', scene: 'daily', icon: 'ri-rocket-line', hue: 210, name: { zh: '太空探索', en: 'Space Exploration' } },
  { id: 'politics', scene: 'daily', icon: 'ri-earth-line', hue: 228, name: { zh: '世界政治', en: 'World Politics' } },
  { id: 'food', scene: 'daily', icon: 'ri-restaurant-2-line', hue: 26, name: { zh: '餐饮美食', en: 'Food & Drink' } },
  { id: 'bakery', scene: 'daily', icon: 'ri-cake-3-line', hue: 14, name: { zh: '面包店', en: 'Bakery' } },
  { id: 'home', scene: 'daily', icon: 'ri-home-4-line', hue: 152, name: { zh: '居家生活', en: 'At Home' } },
  { id: 'plans', scene: 'daily', icon: 'ri-calendar-event-line', hue: 318, name: { zh: '邀约休闲', en: 'Plans & Fun' } },
  { id: 'feelings', scene: 'daily', icon: 'ri-heart-pulse-line', hue: 350, name: { zh: '情绪健康', en: 'Feelings & Health' } },
  { id: 'dentist', scene: 'daily', icon: 'ri-stethoscope-line', hue: 192, name: { zh: '看牙医', en: 'Dentist' } },
  { id: 'shopping', scene: 'daily', icon: 'ri-shopping-bag-3-line', hue: 45, name: { zh: '购物穿搭', en: 'Shopping' } },
  { id: 'coloring', scene: 'daily', icon: 'ri-palette-line', hue: 332, name: { zh: '涂色书', en: 'Coloring Book' } },
  { id: 'help', scene: 'daily', icon: 'ri-hand-heart-line', hue: 245, name: { zh: '沟通求助', en: 'Asking for Help' } },
  { id: 'work', scene: 'daily', icon: 'ri-book-open-line', hue: 100, name: { zh: '工作学习', en: 'Work & Study' } },
  { id: 'kindergarten', scene: 'daily', icon: 'ri-parent-line', hue: 330, name: { zh: '幼儿园老师', en: 'Kindergarten Teacher' } },
  { id: 'nutritionist', scene: 'daily', icon: 'ri-leaf-line', hue: 120, name: { zh: '营养师', en: 'Nutritionist' } },
  { id: 'teamwork', scene: 'business', icon: 'ri-team-line', hue: 200, name: { zh: '项目协作', en: 'Teamwork' } },
  { id: 'standup', scene: 'business', icon: 'ri-presentation-line', hue: 90, name: { zh: '周会汇报', en: 'Weekly Meeting' } },
  { id: 'interview', scene: 'business', icon: 'ri-user-search-line', hue: 305, name: { zh: '求职面试', en: 'Job Interview' } },
  { id: 'intern', scene: 'business', icon: 'ri-user-follow-line', hue: 165, name: { zh: '实习生入职', en: 'New Intern' } },
  { id: 'upward-feedback', scene: 'business', icon: 'ri-feedback-line', hue: 18, name: { zh: '向上反馈', en: 'Upward Feedback' } },
  { id: 'first-day', scene: 'business', icon: 'ri-door-open-line', hue: 138, name: { zh: '入职报到', en: 'First Day' } },
  { id: 'branding', scene: 'business', icon: 'ri-user-voice-line', hue: 236, name: { zh: '品牌部报到', en: 'Branding Desk' } },
  { id: 'company', scene: 'business', icon: 'ri-building-4-line', hue: 78, name: { zh: '公司介绍', en: 'Our Company' } },
  { id: 'courses', scene: 'business', icon: 'ri-translate-2', hue: 262, name: { zh: '语言课程', en: 'Language Courses' } },
  { id: 'duties', scene: 'business', icon: 'ri-task-line', hue: 55, name: { zh: '工作职责', en: 'Job Duties' } },
  { id: 'proposal', scene: 'business', icon: 'ri-draft-line', hue: 248, name: { zh: '方案汇报', en: 'Proposal' } },
  { id: 'office-move', scene: 'business', icon: 'ri-building-2-line', hue: 220, name: { zh: '办公室搬迁', en: 'Office Move' } },
  { id: 'strategy', scene: 'business', icon: 'ri-line-chart-line', hue: 36, name: { zh: '战略研讨', en: 'Strategy' } },
  { id: 'it', scene: 'it', icon: 'ri-terminal-box-line', hue: 172, name: { zh: '研发日常', en: 'Engineering' } },
  { id: 'onboarding', scene: 'it', icon: 'ri-user-add-line', hue: 128, name: { zh: '新人入职', en: 'Onboarding' } },
  { id: 'implementation', scene: 'it', icon: 'ri-route-line', hue: 290, name: { zh: '产品实施', en: 'Implementation' } }
];
