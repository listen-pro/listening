// ==================== TOPICS ====================
// 话题定义。js/data.js 里每条句子用 "topic" 字段指向这里的 id。
// scene：在话题面板里归到哪一组，daily（日常生活）、business（职场商务）或 it（IT 大类）。
// IT 是大类，下面每个 id 是一段独立对话，播放时不会串到别的话题。
// icon：Remix Icon 类名。hue：话题主色的色相（0-360），用于图标和选中态。
// 顺序就是页面上的显示顺序。
const TOPICS = [
  { id: 'travel', scene: 'daily', icon: 'ri-plane-line', hue: 188, name: { zh: '出行旅途', en: 'Travel' } },
  { id: 'food', scene: 'daily', icon: 'ri-restaurant-2-line', hue: 26, name: { zh: '餐饮美食', en: 'Food & Drink' } },
  { id: 'home', scene: 'daily', icon: 'ri-home-4-line', hue: 152, name: { zh: '居家生活', en: 'At Home' } },
  { id: 'plans', scene: 'daily', icon: 'ri-calendar-event-line', hue: 318, name: { zh: '邀约休闲', en: 'Plans & Fun' } },
  { id: 'feelings', scene: 'daily', icon: 'ri-heart-pulse-line', hue: 350, name: { zh: '情绪健康', en: 'Feelings & Health' } },
  { id: 'dentist', scene: 'daily', icon: 'ri-stethoscope-line', hue: 192, name: { zh: '看牙医', en: 'Dentist' } },
  { id: 'shopping', scene: 'daily', icon: 'ri-shopping-bag-3-line', hue: 45, name: { zh: '购物穿搭', en: 'Shopping' } },
  { id: 'help', scene: 'daily', icon: 'ri-hand-heart-line', hue: 245, name: { zh: '沟通求助', en: 'Asking for Help' } },
  { id: 'work', scene: 'daily', icon: 'ri-book-open-line', hue: 100, name: { zh: '工作学习', en: 'Work & Study' } },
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
  { id: 'proposal-help', scene: 'business', icon: 'ri-lightbulb-flash-line', hue: 42, name: { zh: '请教方案', en: 'Proposal Advice' } },
  { id: 'friday-cover', scene: 'business', icon: 'ri-calendar-event-line', hue: 168, name: { zh: '周五代班', en: 'Friday Cover' } },
  { id: 'office-move', scene: 'business', icon: 'ri-building-2-line', hue: 220, name: { zh: '办公室搬迁', en: 'Office Move' } },
  { id: 'strategy', scene: 'business', icon: 'ri-line-chart-line', hue: 36, name: { zh: '战略研讨', en: 'Strategy' } },
  { id: 'sales-report', scene: 'business', icon: 'ri-pie-chart-2-line', hue: 12, name: { zh: '销售报告', en: 'Sales Report' } },
  { id: 'rush-order', scene: 'business', icon: 'ri-timer-line', hue: 8, name: { zh: '紧急订单', en: 'Rush Order' } },
  { id: 'rush-order', scene: 'business', icon: 'ri-timer-line', hue: 118, name: { zh: '紧急订单', en: 'Rush Order' } },
  { id: 'it', scene: 'it', icon: 'ri-terminal-box-line', hue: 172, name: { zh: '研发日常', en: 'Engineering' } },
  { id: 'onboarding', scene: 'it', icon: 'ri-user-add-line', hue: 128, name: { zh: '新人入职', en: 'Onboarding' } },
  { id: 'implementation', scene: 'it', icon: 'ri-route-line', hue: 290, name: { zh: '产品实施', en: 'Implementation' } },
  { id: 'dev-share', scene: 'it', icon: 'ri-share-line', hue: 332, name: { zh: '信息共享', en: 'What We Share' } },
  { id: 'code-review', scene: 'it', icon: 'ri-git-pull-request-line', hue: 204, name: { zh: '代码评审', en: 'Code Review' } }
];
