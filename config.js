/* 像素广场 · 两个页面共用。配置修改后请同时刷新大屏和手机。 */
window.Plaza = (() => {
  'use strict';
  const config = {
    // EMQX Cloud Serverless 杭州实例。此处只可使用 MQTT 客户端凭据，禁止填写部署 API 的 App Secret。
    // 填 MQTT 客户端账号，限定到下方 Topic。静态网页里的密码所有访客都能看到。
    broker: 'wss://xe2ac023.ala.cn-hangzhou.emqxsl.cn:8084/mqtt',
    username: 'plaza_25a8c3608d',
    password: '__PLAZA_MQTT_PASSWORD__',
    topic: 'pixel-plaza/9971b83a4610ce7dc2292e74/join', // 换场次时请同步更新控制台中本账号的允许规则
    maxPeople: 150,
    showVillagers: true  // 初次打开时展示示例村民，第一位观众进场或清场后退出
  };

  const colors = {
    hair:  ['#49354a','#955337','#ea8945','#f4c451','#51af98','#6a83ce','#9e74cb','#ed829f'],
    shirt: ['#ed5650','#f48c3c','#ffcc42','#65bb66','#39bfbc','#508af0','#a37ae3','#f478ae'],
    pants: ['#384262','#755248','#be8644','#567b54','#267c83','#4b73b4','#7756a0','#e8d5b1']
  };
  const accessories = { none: '无', sprout: '嫩芽', glasses: '眼镜', cap: '鸭舌帽', flower: '小花' };
  const pick = array => array[Math.floor(Math.random() * array.length)];
  function randomLook() {
    return {hair: pick(colors.hair), shirt: pick(colors.shirt), pants: pick(colors.pants),
            accessory: pick(Object.keys(accessories))};
  }
  function id() {
    const a = new Uint8Array(12);
    crypto.getRandomValues(a);
    return Array.from(a, n => n.toString(16).padStart(2, '0')).join('');
  }

  // 包括组合表情在内，尽可能按屏幕上看到的字数计数。
  const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('zh', {granularity:'grapheme'}) : null;
  const chars = str => segmenter ? Array.from(segmenter.segment(str), part => part.segment) : Array.from(str);
  function clean(str, limit) {
    if (typeof str !== 'string') return '';
    const text = chars(str.slice(0, 256).replace(/[\u0000-\u001f\u007f-\u009f\u200b\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim())
      .slice(0, limit).join('');
    return /[^\s\u00ad\u034f\u200b-\u200f\u2060\u2800\ufe00-\ufe0f]/.test(text) ? text : '';
  }
  // 网络与本地缓存均视作外部输入。只拷贝协议字段，颜色只能是六位十六进制。
  function validate(raw) {
    if (!raw || typeof raw.id !== 'string' || !/^[\w-]{1,80}$/.test(raw.id)
        || !Number.isSafeInteger(raw.ts) || raw.ts <= 0) return null;
    const name = clean(raw.name, 10);
    const msg = clean(raw.msg, 20);
    const a = raw.appearance;
    if (!name || !a || !Object.keys(colors).every(k =>
      typeof a[k] === 'string' && /^#[a-f\d]{6}$/i.test(a[k]))) return null;
    const accessory = Object.keys(accessories).includes(a.accessory) ? a.accessory : 'none';
    return {id:raw.id, name, msg, ts:raw.ts,
      appearance:{hair:a.hair, shirt:a.shirt, pants:a.pants, accessory}};
  }

  function connect(role) {
    const options = {
      clientId: role + '_' + id().slice(0, 16), protocolVersion: 4,
      clean: true, keepalive: 30, connectTimeout: 10000,
      reconnectPeriod: role === 'screen' ? 3500 : 0,
      resubscribe: false, queueQoSZero: false, timerVariant: 'native'
    };
    if (config.username) {
      options.username = config.username;
      options.password = config.password;
    }
    return window.mqtt.connect(config.broker, options);
  }

  function shade(hex, value) {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255];
    return 'rgb(' + c.map(v => Math.round(value > 0 ? v + (255 - v) * value : v * (1 + value))).join(',') + ')';
  }

  // 21 × 30 原创精灵。坐标定位在双脚中点，step 为 -1、0、1。
  // 只用整数矩形绘制，镜像不会影响昵称和气泡。
  function drawPerson(ctx, x, y, scale, a, step = 0, left = false, blink = false) {
    const ink = '#392b40', skin = '#ffdaa4', blush = '#f48c79', peach = '#eb9766';
    const h = a.hair, s = a.shirt, p = a.pants;
    const hd = shade(h,-.35), hl = shade(h,.32), sd = shade(s,-.28);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(left ? -scale : scale, scale);
    ctx.translate(-10,-30);
    const r = (x,y,w,h,c) => { ctx.fillStyle = c; ctx.fillRect(x,y,w,h); };
    const line = (x,y,w,c) => r(x,y,w,1,c);
    function rows(y, spans, color) {
      for(const [x,w] of spans) line(x,y++,w,color);
    }
    // 鞋、裤腿、袖子和小翻领
    for (let i = 0; i < 2; i++) {
      const dx = i ? 11 : 5, rise = step === (i ? 1 : -1) ? 2 : 0;
      r(dx,24,5,6-rise,ink);
      r(dx+1,24,3,4-rise,p);
      r(dx+1,25,1,2-rise,shade(p,.19));
      line(dx+1,28-rise,3,'#fff1cd');
    }
    const bounce = step ? -1 : 0;
    ctx.translate(0,bounce);
    r(5,18,11,8,ink); r(6,20,9,5,sd); r(7,20,7,4,s);
    for (let i=0;i<2;i++) {
      const dx = i ? 15 : 2, dy = i ? step : -step;
      r(dx,20+dy,4,5,ink); r(dx+1,21+dy,2,2,s); line(dx+1,23+dy,2,skin);
    }
    line(8,20,5,'#fffcdd'); line(9,21,3,'#fff8da');
    line(10,22,1,sd); line(10,24,1,sd);
    // 头发、耳朵与脸颊
    rows(5,[[6,9],[4,13],[3,15],[2,17]],ink);
    r(1,9,19,8,ink); r(3,17,15,2,ink); line(5,19,11,ink);
    rows(6,[[6,9],[4,13],[3,15]],h);
    r(2,9,17,7,hd); r(2,9,16,4,h); r(4,13,13,5,peach);
    line(5,18,11,peach); r(5,12,11,6,skin); r(4,14,13,3,skin);
    line(6,18,9,skin); line(2,15,2,peach); line(17,15,2,peach);
    r(3,12,2,3,hd); r(16,12,2,3,hd);
    line(5,12,2,hd); line(8,12,3,hd); line(12,12,4,hd);
    r(3,10,3,3,h); r(6,10,2,2,h); r(8,11,2,2,h); r(12,10,3,2,h);
    r(15,11,2,2,h); line(4,9,3,hl); line(6,8,3,hl); line(11,8,2,hl);
    line(4,16,2,blush); line(15,16,2,blush);
    for(const dx of [7,13]) {
      if (blink) line(dx-1,15,3,ink);
      else { r(dx,14,2,2,ink); line(dx,14,1,'#514059'); }
    }
    line(10,17,2,'#a95150');
    switch (a.accessory) {
      case 'sprout':
        r(10,3,1,4,ink);
        rows(0,[[14,3],[12,6],[11,6],[11,5],[11,3]],ink);
        r(13,2,3,1,'#6bbe47'); line(12,3,3,'#8ad641'); line(14,1,3,'#c4f965');
        rows(1,[[5,3],[4,6],[5,5],[6,4]],ink);
        line(5,2,3,'#c9f86b'); line(6,3,3,'#79cb40'); break;
      case 'glasses':
        line(3,14,15,ink);
        for (const dx of [5,12]) {
          r(dx,13,6,4,ink); r(dx+1,14,4,2,'#ffedcb');
          r(dx+2,14,1,2,ink); line(dx+1,14,1,'#fff');
        }
        break;
      case 'cap':
        rows(3,[[7,7],[4,13],[3,15],[2,17]],ink);
        r(2,7,17,4,ink); r(3,7,15,3,'#c63b43');
        rows(4,[[7,7],[5,11],[4,13],[4,13]],'#ff6153');
        line(6,6,3,'#ff9e70'); r(12,6,3,3,'#fff6c7');
        r(10,9,11,3,ink); line(11,10,9,'#f84e44'); break;
      case 'flower':
        r(3,7,3,7,ink); r(1,9,7,3,ink);
        r(4,8,1,5,'#fffdea'); line(2,10,5,'#fffdea');
        r(3,9,3,3,'#ffd341'); line(4,10,1,'#ff9436'); break;
    }
    ctx.restore();
  }
  return {config, colors, accessories, randomLook, id, chars, clean, validate, connect, shade, drawPerson};
})();
