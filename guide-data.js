'use strict';

const giftTasks = [
  ['gift', '已買好交換禮物'],
  ['gift-wrap', '已經偷偷包裝好'],
  ['gift-bag', '已將禮物放進出遊行李']
];
const registration = {
  notebookUrl: '',
  pending: 'LINE 群組記事本將另行公布',
  organizerNote: '屆時力葳會在 LINE 群組開記事本，請大家記得前往登記喔！',
  tasks: [
    {place: 'lunch', occasion: '午餐', title: '素萍小吃・餐點選擇', item: '已完成素萍小吃餐點登記。', reminder: '請先看看想吃什麼，屆時記得至 LINE 群組記事本登記！'},
    {place: 'bike', occasion: '自行車活動', title: '旅人租車・車款選擇', item: '已完成自行車款式登記。', prompt: '先看看你想騎哪一款自行車吧！', reminder: '屆時力葳會在 LINE 群組開記事本，記得登記自己想租的車款唷！'},
    {place: 'pear', occasion: '晚餐', title: '梨子咖啡・餐點選擇', item: '已完成梨子咖啡餐點登記。', reminder: '請先看看想吃的餐點，屆時記得至 LINE 群組記事本登記！'}
  ]
};
const guide = {
  version: '3.26.1', updated: '2026-12-24',
  registration,
  gift: {
    tasks: giftTasks, budget: 'NT$500 以上', condition: '全新品、非贈品',
    theme: '主題不限，盡情發揮創意！', note: '請大家用心準備喔！'
  },
  cyclingTips: ['穿著舒適、方便活動的衣褲和適合騎車的鞋子。', '攜帶保暖外套與飲用水，騎乘時配戴安全帽。', '依體力調整速度，留意自行車道行人及其他車輛。', '依當日集合安排準時返回。'],
  packing: [
    {title: '我的神秘禮物任務', items: giftTasks},
    {title: '餐點與車款登記', kind: 'registration', items: registration.tasks.map(task => ['register-' + task.place, task.item])},
    {title: '必備物品', items: [['brush', '牙刷'], ['paste', '牙膏'], ['id', '身分證／健保卡'], ['clothes', '換洗衣物'], ['coat', '保暖外套']]},
    {title: '建議攜帶', items: [['charger', '手機充電器'], ['battery', '行動電源'], ['rain', '雨傘或雨衣'], ['water', '水壺'], ['daypack', '小背包（自行車活動使用）'], ['shoes', '舒適好走的鞋子'], ['medicine', '個人常用藥品'], ['motion', '暈車藥（有需要者）']]}
  ],
  provided: '民宿有提供洗髮乳、沐浴乳、浴毛巾及吹風機。',
  weather: [
    {name: '台中北屯', place: 'pear', official: 'https://www.cwa.gov.tw/V8/C/W/Town/Town.html?TID=6600008'},
    {name: '南投水里', place: 'lunch', official: 'https://www.cwa.gov.tw/V8/C/W/Town/Town.html?TID=1000811'},
    {name: '魚池／日月潭', place: 'bike', official: 'https://www.cwa.gov.tw/V8/C/W/Town/Town.html?TID=1000809'}
  ],
  // 僅填入已取得公開同意的活動連結。
  memories: {'團體合照': '', '共同相簿': '', '旅行精彩瞬間': '', '精心時刻分享': ''}
};
