/* NYM 和 WWY 的婚礼 · 两个页面共用。配置修改后请同时刷新大屏和手机。 */
window.Plaza = (() => {
  'use strict';
  const config = {
    // EMQX Cloud Serverless 杭州实例。此处只可使用 MQTT 客户端凭据，禁止填写部署 API 的 App Secret。
    // 填 MQTT 客户端账号，限定到下方 Topic。静态网页里的密码所有访客都能看到。
    broker: 'wss://xe2ac023.ala.cn-hangzhou.emqxsl.cn:8084/mqtt',
    username: 'plaza_25a8c3608d',
    password: '__PLAZA_MQTT_PASSWORD__',
    topic: 'pixel-plaza/9971b83a4610ce7dc2292e74/join', // 换 Topic 需要更新本账号的允许规则，另开签到簿只需更换 eventId
    eventId: 'lemon-wedding-1', // 两端共用的场次，区分存档、补发消息、已签到姓名
    maxPeople: 150,
    showVillagers: true  // 示例宾客不计入签到，收到首条签到或清场后退出
  };

  const colors = {
    hair:  ['#483b42','#825242','#bd734a','#e9b960','#588474','#50647e','#96759c','#d98183'],
    shirt: ['#fff4da','#f27b68','#ffa658','#ffda54','#86be73','#55b6a2','#79a7dc','#ea91ad'],
    pants: ['#394863','#765144','#c28950','#5c805a','#307979','#527caa','#866893','#e9d2a5']
  };
  const hairstyles = { short: '短发', long: '长发', bun: '丸子头', twins: '双马尾' };
  const outfits = { pants: '长裤', suit: '西装', dress: '连衣裙', overalls: '背带裤' };
  const accessories = {
    none: '无', crown: '小皇冠', bow: '蝴蝶结', lemon: '小柠檬', heart: '爱心',
    shades: '墨镜', flower: '小花', sprout: '嫩芽', glasses: '眼镜', cap: '鸭舌帽'
  };
  const sides = { both: '共同好友', groom: '新郎亲友', bride: '新娘亲友' };
  const pick = array => array[Math.floor(Math.random() * array.length)];
  function randomLook() {
    return {hair: pick(colors.hair), shirt: pick(colors.shirt), pants: pick(colors.pants),
            hairstyle: pick(Object.keys(hairstyles)), outfit: pick(Object.keys(outfits)),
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
    // 保留组合表情所需的连接符、变体选择符和旗帜标签。丢弃控制符和孤立代理项。
    const text = str.slice(0, 256).replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\u2028\u2029\u2800]/gu,
      c => /[\u200c\u200d\ufe00-\ufe0f\u{e0020}-\u{e007f}\u{e0100}-\u{e01ef}]/u.test(c) ? c : '');
    const result = chars(text.trim().normalize('NFC')).slice(0, limit).join('').trim();
    return /[^\s\p{M}\p{Cf}\p{Default_Ignorable_Code_Point}]/u.test(result) ? result : '';
  }
  // 归一化只用于判断重名，保留原昵称的大小写、间距和表情。
  function nameKey(name) {
    const folded = clean(name, 10).normalize('NFKC').toLowerCase().replace(/[\ufe0e\ufe0f]/g, '');
    // 表情之间的连接符和旗帜标签有实际意义，例如 👩‍💻 和 👩💻。
    return folded.replace(/(\p{Extended_Pictographic}\p{Emoji_Modifier}?\u200d(?=\p{Extended_Pictographic})|🏴[\u{e0020}-\u{e007e}]+\u{e007f})|[\s\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, '$1');
  }
  function option(choices, value, fallback) {
    return typeof value === 'string' && Object.prototype.hasOwnProperty.call(choices, value) ? value : fallback;
  }
  // 网络与本地缓存均视作外部输入。只拷贝协议字段，颜色只能是六位十六进制。
  function validate(raw) {
    if (!raw || raw.eventId !== config.eventId || typeof raw.id !== 'string' || !/^[\w-]{1,80}$/.test(raw.id)
        || !Number.isSafeInteger(raw.ts) || raw.ts <= 0) return null;
    const name = clean(raw.name, 10);
    const msg = clean(raw.msg, 20);
    const a = raw.appearance;
    if (!name || !a || typeof a !== 'object' || !Object.keys(colors).every(k =>
      typeof a[k] === 'string' && /^#[a-f\d]{6}$/i.test(a[k]))) return null;
    return {
      eventId: config.eventId, id: raw.id, name, msg, ts: raw.ts, side: option(sides, raw.side, 'both'),
      appearance: {
        hair: a.hair, shirt: a.shirt, pants: a.pants,
        hairstyle: option(hairstyles, a.hairstyle, 'short'),
        outfit: option(outfits, a.outfit, 'pants'),
        accessory: option(accessories, a.accessory, 'none')
      }
    };
  }

  const placeholder = ['__PLAZA', 'MQTT', 'PASSWORD__'].join('_');
  const isLocalDebug = !config.password || config.password === placeholder;
  const localRetainedKey = () => 'plaza.retained:' + config.topic;
  const localChannelName = () => 'plaza.bus:' + config.topic;
  const resetStorageKey = () => 'plaza.reset:' + config.eventId;

  function parseReset(raw) {
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw); } catch (_) { return null; }
    }
    if (!raw || raw.type !== 'reset' || raw.eventId !== config.eventId
        || typeof raw.resetId !== 'string' || !/^[\w-]{1,80}$/.test(raw.resetId)
        || !Number.isSafeInteger(raw.resetAt) || raw.resetAt <= 0) return null;
    return { type: 'reset', eventId: config.eventId, resetAt: raw.resetAt, resetId: raw.resetId };
  }
  function readLocalReset() {
    try { return parseReset(localStorage.getItem(resetStorageKey())); }
    catch (_) { return null; }
  }
  function writeLocalReset(reset) {
    const valid = parseReset(reset);
    if (!valid) return null;
    const current = readLocalReset();
    if (current && current.resetAt > valid.resetAt) return current;
    try { localStorage.setItem(resetStorageKey(), JSON.stringify(valid)); } catch (_) {}
    return valid;
  }

  function connectLocal() {
    const listeners = { connect: [], message: [], close: [], error: [] };
    const subscribed = new Set();
    let ended = false;
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(localChannelName()) : null;
    const emit = (event, ...args) => {
      for (const fn of listeners[event] || []) fn(...args);
    };
    if (channel) {
      channel.onmessage = ({ data }) => {
        if (!ended && data && subscribed.has(data.topic) && typeof data.payload === 'string') {
          emit('message', data.topic, data.payload);
        }
      };
    }
    const client = {
      connected: false,
      on(event, fn) {
        (listeners[event] || (listeners[event] = [])).push(fn);
        return client;
      },
      subscribe(topic, opts, cb) {
        if (typeof opts === 'function') { cb = opts; opts = {}; }
        subscribed.add(topic);
        setTimeout(() => {
          if (ended) return;
          cb?.(null, [{ topic, qos: opts?.qos ?? 1 }]);
          if (topic === config.topic) {
            try {
              const retained = localStorage.getItem(localRetainedKey());
              if (retained) emit('message', topic, retained);
            } catch (_) {}
          }
        }, 0);
        return client;
      },
      publish(topic, message, opts, cb) {
        if (typeof opts === 'function') { cb = opts; opts = {}; }
        const str = typeof message === 'string' ? message : new TextDecoder().decode(message);
        if (opts?.retain && topic === config.topic) {
          try {
            if (str) localStorage.setItem(localRetainedKey(), str);
            else localStorage.removeItem(localRetainedKey());
          } catch (_) {}
        }
        channel?.postMessage({ topic, payload: str });
        setTimeout(() => {
          if (ended) return;
          if (subscribed.has(topic)) emit('message', topic, str);
          cb?.(null);
        }, 0);
        return client;
      },
      end() {
        ended = true;
        client.connected = false;
        subscribed.clear();
        channel?.close();
      }
    };
    setTimeout(() => {
      if (ended) return;
      client.connected = true;
      emit('connect');
    }, 10);
    return client;
  }

  // 同一浏览器每场只让一个主屏复用持久会话。单独测试可用 temporary 临时会话。
  function connect(role) {
    if (isLocalDebug) return connectLocal();
    const persistent = role === 'screen';
    let clientId = (persistent ? 's' : 't') + id().slice(0, 22);
    if (persistent) {
      const key = 'plaza.screen:' + JSON.stringify([config.topic, config.eventId]);
      try {
        const saved = localStorage.getItem(key);
        if (/^s[a-f\d]{22}$/.test(saved)) clientId = saved;
        else localStorage.setItem(key, clientId);
      } catch (_) { /* 禁用存储时仍可在本页重连。 */ }
    }
    const options = {
      clientId, protocolVersion: 4, clean: !persistent,
      keepalive: 30, connectTimeout: 10000, reconnectPeriod: 3500,
      resubscribe: false, queueQoSZero: false, timerVariant: 'native'
    };
    if (config.username) {
      options.username = config.username;
      options.password = config.password;
    }
    return window.mqtt.connect(config.broker, options);
  }

  // 手机仅发送一条 MQTT 3.1.1 消息。字符串按 UTF-8 字节数计长，报文剩余长度用 128 进制。
  function packet(header, ...parts) {
    let length = parts.reduce((n, part) => n + part.length, 0);
    const prefix = [header];
    do {
      prefix.push((length & 127) | (length > 127 ? 128 : 0));
      length >>>= 7;
    } while (length);
    return new Uint8Array(prefix.concat(...parts));
  }

  function publishOnce(connectBytes, subscribeBytes, unsubscribeBytes, publishBytes, checkReset) {
    return new Promise((resolve, reject) => {
      let socket, done = false, stage = 'connack', seenReset = null, resolvedResetId = '';
      const decoder = new TextDecoder();
      const lost = '网络连接中断，请检查网络后重试';
      const invalid = '入场服务响应异常，请稍后重试';
      const timeout = setTimeout(() => finish('等待入场确认超时，请检查网络后重试', true), 8000);
      function finish(message, retryable = false, duplicate = false) {
        if (done) return;
        done = true;
        clearTimeout(timeout);
        if (socket) {
          socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
          if (!message || duplicate) {
            try { socket.send(new Uint8Array([0xe0, 0])); } catch (_) {} // DISCONNECT
          }
          try { socket.close(); } catch (_) {}
        }
        if (message) reject(Object.assign(new Error(message), { retryable, duplicate }));
        else resolve(resolvedResetId);
      }
      try {
        socket = new WebSocket(config.broker, 'mqtt');
        socket.binaryType = 'arraybuffer';
      } catch (_) {
        finish('无法连接入场服务，请用手机系统浏览器打开');
        return;
      }
      function send(bytes) {
        try { socket.send(bytes); } catch (_) { finish(lost, true); }
      }
      function tryPublish() {
        const nextResetId = checkReset(seenReset);
        if (nextResetId === false) {
          finish('这个名字已发送过，请换个名字或查看大屏。', false, true);
          return;
        }
        resolvedResetId = nextResetId;
        stage = 'puback';
        send(publishBytes);
      }
      socket.onerror = socket.onclose = () => finish(lost, true);
      socket.onopen = () => send(connectBytes);

      let buf = new Uint8Array(0);
      socket.onmessage = ({ data }) => {
        if (!(data instanceof ArrayBuffer)) return finish(invalid);
        const chunk = new Uint8Array(data);
        if (buf.length) {
          const merged = new Uint8Array(buf.length + chunk.length);
          merged.set(buf, 0);
          merged.set(chunk, buf.length);
          buf = merged;
        } else {
          buf = chunk;
        }
        while (buf.length >= 2) {
          const header = buf[0], type = header & 0xf0, flags = header & 0x0f;
          let mult = 1, remLen = 0, idx = 1, complete = false;
          while (idx < buf.length) {
            if (idx > 4) return finish(invalid);
            const b = buf[idx++];
            remLen += (b & 127) * mult;
            if ((b & 128) === 0) { complete = true; break; }
            mult *= 128;
          }
          if (!complete) {
            if (idx > 4) return finish(invalid);
            return;
          }
          if (buf.length < idx + remLen) return;
          const body = buf.subarray(idx, idx + remLen);
          buf = buf.subarray(idx + remLen);

          if (type === 0x20) { // CONNACK
            if (stage !== 'connack' || body.length !== 2) return finish(invalid);
            if (body[1] === 3) return finish('入场服务繁忙，请稍后重试', true);
            if (body[1] !== 0) return finish('入场服务拒绝连接，请联系现场工作人员');
            stage = 'suback';
            send(subscribeBytes);
          } else if (type === 0x30) { // PUBLISH（读取可能存在的保留重置消息）
            if (body.length < 2) return finish(invalid);
            const topicLen = (body[0] << 8) | body[1];
            const qos = (flags >> 1) & 3;
            const offset = 2 + topicLen + (qos > 0 ? 2 : 0);
            if (offset > body.length) return finish(invalid);
            if (qos === 1) send(new Uint8Array([0x40, 2, body[2 + topicLen], body[3 + topicLen]]));
            const reset = parseReset(decoder.decode(body.subarray(offset)));
            if (reset && (!seenReset || reset.resetAt >= seenReset.resetAt)) seenReset = reset;
          } else if (type === 0x90) { // SUBACK
            if (stage !== 'suback' || body.length !== 3 || body[0] !== 0 || body[1] !== 2) return finish(invalid);
            if (body[2] === 0x80) {
              tryPublish();
            } else {
              stage = 'unsuback';
              send(unsubscribeBytes);
            }
          } else if (type === 0xb0) { // UNSUBACK
            if (stage !== 'unsuback' || body.length !== 2 || body[0] !== 0 || body[1] !== 3) return finish(invalid);
            tryPublish();
          } else if (type === 0x40) { // PUBACK
            if (stage !== 'puback' || body.length !== 2 || body[0] !== 0 || body[1] !== 1) return finish(invalid);
            return finish();
          } else if (type !== 0xd0) {
            return finish(invalid);
          }
        }
      };
    });
  }

  async function sendJoin(data, onStatus = () => {}, shouldSend = () => true, skipJitter = false) {
    const entry = validate(data);
    if (!entry) throw new Error('请检查昵称和装扮，刷新页面后重试');
    function resolveReset(brokerReset) {
      if (brokerReset) writeLocalReset(brokerReset);
      const effectiveResetId = (brokerReset || readLocalReset())?.resetId || '';
      return shouldSend(effectiveResetId) ? effectiveResetId : false;
    }
    if (isLocalDebug) {
      onStatus('正在发送…');
      await new Promise(resolve => setTimeout(resolve, 100));
      let brokerReset = null;
      try { brokerReset = parseReset(localStorage.getItem(localRetainedKey())); } catch (_) {}
      const effectiveResetId = resolveReset(brokerReset);
      if (effectiveResetId === false) {
        throw Object.assign(new Error('这个名字已发送过，请换个名字或查看大屏。'), { duplicate: true });
      }
      const raw = JSON.stringify(entry);
      if (typeof BroadcastChannel === 'function') {
        const channel = new BroadcastChannel(localChannelName());
        channel.postMessage({ topic: config.topic, payload: raw });
        channel.close();
      }
      return effectiveResetId;
    }
    if (typeof TextEncoder === 'undefined' || typeof WebSocket === 'undefined') {
      throw new Error('当前浏览器不支持入场，请用手机系统浏览器打开');
    }
    const encoder = new TextEncoder();
    function field(value) {
      const bytes = encoder.encode(value);
      if (bytes.length > 65535) throw new Error('入场配置有误，请联系现场工作人员');
      return [bytes.length >> 8, bytes.length & 255, ...bytes];
    }
    const payload = encoder.encode(JSON.stringify(entry));
    if (payload.length > 2048) throw new Error('资料过长，请缩短昵称或祝福语');
    const topicField = field(config.topic);
    const credentials = config.username ? [field(config.username), field(config.password)] : [];
    const hello = packet(0x10, field('MQTT'), [4, credentials.length ? 0xc2 : 2, 0, 30],
      field('p' + id().slice(0, 22)), ...credentials);
    const subscribe = packet(0x82, [0, 2], topicField, [0]);
    const unsubscribe = packet(0xa2, [0, 3], topicField);
    // QoS 1，不保留。重试使用全新干净会话，复用入场 ID 和整份资料。
    const publish = packet(0x32, topicField, [0, 1], Array.from(payload));
    for (let i = 0; i < 3; i++) {
      if (navigator.onLine === false) throw new Error('手机已离线，请联网后重试');
      onStatus(i ? '正在重试（' + (i + 1) + '/3）…' : '准备入场…');
      const delay = i ? 600 * 2 ** (i - 1) * (1 + Math.random()) : (skipJitter ? 0 : Math.random() * 2000);
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      onStatus('正在发送…');
      try { return await publishOnce(hello, subscribe, unsubscribe, publish, resolveReset); }
      catch (err) { if (!err.retryable || i === 2) throw err; }
    }
  }

  function shade(hex, value) {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255];
    return 'rgb(' + c.map(v => Math.round(value > 0 ? v + (255 - v) * value : v * (1 + value))).join(',') + ')';
  }

  // 启动时把每行连续同色的像素合成整数矩形。句点留空，服装和发色在绘制时替换。
  function pixels(...rows) {
    const spans = [];
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length;) {
        const start = x, key = row[x++];
        while (row[x] === key) x++;
        if (key !== '.') spans.push([start, y, x - start, key]);
      }
    });
    return spans;
  }

  const palette = {
    X:'#3c3036', f:'#ffe1bd', e:'#edaa83', b:'#ff9987', m:'#b25252', i:'#684347',
    w:'#fffef0', W:'#fff1c8', g:'#d58734', y:'#ffc537', a:'#ffec63',
    r:'#ff807a', R:'#bd4855', v:'#b2db60', t:'#68aa59', u:'#356747',
    k:'#323345', j:'#716171', A:'#84b8c0', l:'#c8a4ec'
  };
  function beginSprite(ctx, x, y, scale, width, left, inks) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(left ? -scale : scale, scale);
    ctx.translate(-width / 2, -35);
    return (sprite, dx, dy) => {
      for (const [sx, sy, w, key] of sprite) {
        ctx.fillStyle = inks[key];
        ctx.fillRect(dx + sx, dy + sy, w, 1);
      }
    };
  }

  const hairTop = pixels(
    '......XXXXXXXX......',
    '....XXhhhhhhhhXX....',
    '...XhhHHHHhhhhhhX...',
    '..XhhHHhhhhHHhhhhX..',
    '.XhhHhhhhhhhhhhhhhX.',
    '.XhhhhhhhhhhhhhhhdX.',
    'XhhhhhhhhhhhhhhhhhdX'
  );
  const face = pixels(
    'XhdeeeffffffffeeedhX',
    'XhdffffffffffffffdhX',
    'XhdffffffffffffffdhX',
    'XdffffffffffffffffdX',
    'XeffffffffffffffffeX',
    'XefbbffffffffffbbfeX',
    '.XebbfffmffmfffbbeX.',
    '..XefffffmmfffffeX..',
    '...XXeffffffffeXX...',
    '.....XXXXXXXXXX.....'
  );
  const eyes = pixels('XX......XX','wX......wX','ii......ii');
  const blinkEyes = pixels('XXX.....XXX');
  const fringe = {
    short: pixels(
      'XhhhhhhhhhhhhhhhhddX',
      'XhhhhdhhhdhhhhhhddhX',
      'Xhhdd.hhd..dhhdd.hhX',
      'Xhd...dd.....d...dhX',
      '.d................d.'
    ),
    long: pixels(
      'XhhhhhhhhhhhhhhhhhdX',
      'Xhhhhhhhd..dhhhhhhdX',
      'Xhhhhhdd....ddhhhhdX',
      'Xhhhdd........ddhhdX',
      'Xhhd............dhdX',
      'Xhd..............dhX'
    ),
    bun: pixels(
      'XdhhhhhhhhhhhhhhhhdX',
      'XhdddhhhhhhhhhhdddhX',
      'Xhd.eeddhhhhhdd..dhX',
      '.hd.....ddddd....dh.',
      '.d...............dh.',
      '..................d.'
    ),
    twins: pixels(
      'XhhhhhhhhhhhhhhhhhdX',
      'XhhhhdhhhhdhhhhdhhhX',
      'XhhdddhhdddhhdddhhdX',
      'Xhd...dd...dd...dhdX',
      '.d................d.'
    )
  };
  const bun = pixels(
    '...XXXXXX...',
    '..XhhHHhhX..',
    '.XhHHhhhhhX.',
    '.XhhhhhhhdX.',
    '.XdhhhhdddX.',
    '..XddddddX..',
    '...XWWWWX...'
  );
  const longHair = pixels(
    '..XhhhhhhhhhhhhhhhhhhX..',
    '..XddddddddddddddddddX..',
    '..XhddddddddddddddddhX..',
    '..XhhddddddddddddddhhX..',
    '.XhhhddddddddddddddhhhX.',
    '.XhhddddddddddddddddhhX.',
    '.XhHhddddddddddddddhHhX.',
    '.XhhhddddddddddddddhhhX.',
    'XhhddddddddddddddddddhhX',
    'XhhdhddddddddddddddhdhhX',
    '.XddhddddddddddddddhddX.',
    '..XXdXddddddddddddXdXX..',
    '....X.XXXXXXXXXXXX.X....'
  );
  const ponytails = pixels(
    '...XXX..................XXX...',
    '..XhhhXX..............XXhhhX..',
    '.XhHHhrX..............XrhHHhX.',
    '.XHhhrX................XrhhHX.',
    'XhhhdX..................XdhhhX',
    'XhhhdX..................XdhhhX',
    'XhhhdX..................XdhhhX',
    '.XhhdX..................XdhhX.',
    '.XhhdX..................XdhhX.',
    '.XhhdX..................XdhhX.',
    'XhhdX....................XdhhX',
    '.XddX....................XddX.',
    '..XX......................XX..'
  );

  const leg = pixels('XppppX','XPpppX','XPpppX','XppqqX','XwwwWX','XjjkkX','XXXXXX');
  const sleeve = pixels('.XXX','XLLs','XssD','XDDX','XffX','XfeX','.XX.');
  const cuff = pixels('.XXX','XLss','XssD','XsDX','XwWX','XffX','.XX.');
  const puff = pixels('.XXX','XLss','XssD','XWWX','XffX','XfeX','.XX.');
  const tops = {
    pants: pixels(
      'XXXXXXXXXXXX',
      'XLssWeeWssDX',
      'XLswwwwwwsDX',
      'XLssswwsssDX',
      'XLsssDssssDX',
      'XsssswssssDX',
      'XssssDssssDX',
      'XDDDDDDDDDDX',
      'XXXXXXXXXXXX'
    ),
    suit: pixels(
      'XXXXXXXXXXXX',
      'XLsWWffWWsDX',
      'XLsswTTwssDX',
      'XsDsTwwTsDsX',
      'XsLDswwsDLsX',
      'XssLDwwDLssX',
      'XsssLDDsssDX',
      'XsssgDssssDX',
      'XDDDDXXDDDDX',
      'XXXXX..XXXXX'
    ),
    dress: pixels(
      '....XXXXXXXX....',
      '...XLsWffWsDX...',
      '...XLswwwwsDX...',
      '...XLssssssDX...',
      '...XppPppPppX...',
      '..XssppPPppssX..',
      '..XLssLssLssDX..',
      '.XLssLssssLssDX.',
      '.XssDLssssLDssX.',
      'XssDDssssssDDssX',
      'XpPPppPPPPppPPpX',
      '.XXXXXX..XXXXXX.'
    ),
    overalls: pixels(
      'XXXXXXXXXXXX',
      'XLpPWeeWpPsX',
      'XLpPwwwwpPsX',
      'XsyppppppysX',
      'XspPPPPPPpsX',
      'XspqppppqpsX',
      'XpppqqqqpppX',
      'XppppppppppX',
      'XppppqqppppX'
    )
  };

  // 配饰单独定位，发饰偏向一侧以露出丸子头。garland 为新娘专属花箍。
  const ornaments = {
    garland: [7, 7, pixels(
      '..t.aa..rr..aa.t',
      '.taayytrWrryyaat',
      'rWrt..t....t..ll'
    )],
    crown: [8, 2, pixels(
      '......XX......',
      'XX...XaaX...XX',
      'XaX..XwwX..XaX',
      'XwaXXaaaaXXawX',
      '.XaaaywwyaaaX.',
      '.XayyyrryyyaX.',
      '.XggggggggggX.',
      '..XXXXXXXXXX..'
    )],
    bow: [4, 4, pixels(
      '.XXX.....XXX.',
      'XwrrXX.XXrrrX',
      'XrrRrrXrrRrrX',
      'XrrrRXrXRrrrX',
      'XrrrRXRXRrrRX',
      'XrrRXX.XXRrrX',
      '.XXX.....XXX.'
    )],
    lemon: [4, 3, pixels(
      '...XX....XXX',
      '..XvtX.XXvtX',
      '..XttXXvttX.',
      '...XXXuuXX..',
      '..XaaayXX...',
      '.XawaaaayX..',
      'XawaaaaayX..',
      'XaaaaaayyX..',
      'XyaaayyyX...',
      '.XyyyyXX....',
      '..XXXX......'
    )],
    heart: [5, 4, pixels(
      '.XXX..XXX.',
      'XwrrXXrrrX',
      'XwrrrrrrrX',
      'XrrrrrrrRX',
      '.XrrrrrRX.',
      '..XrrrRX..',
      '...XrRX...',
      '....XX....'
    )],
    shades: [6, 14, pixels(
      '.XXXXXXX..XXXXXXX.',
      'XXkkAAkXXXXkkAAkXX',
      '.XkAAkkX..XkAAkkX.',
      '.XkkkkkX..XkkkkkX.',
      '..XXXXX....XXXXX..'
    )],
    flower: [4, 6, pixels(
      '...XXX...',
      '..XwwwX..',
      '.XXwwwXX.',
      'XwwyyywwX',
      'XwwyaywwX',
      'XwwgygwwX',
      '.XXwwwXX.',
      '..XWWWX..',
      '...XXX...'
    )],
    sprout: [8, 1, pixels(
      '.........XXXX.',
      '.XXX...XXvvtX.',
      'XvvvX.XvvtttX.',
      'XtttvXvtttXX..',
      '.XXttXttXX....',
      '...XXutX......',
      '.....XuX......',
      '.....XuX......'
    )],
    glasses: [6, 14, pixels(
      '..XXXXX....XXXXX..',
      '.Xw....X..Xw....X.',
      'XXw....XXXXw....XX',
      '.X.....X..X.....X.',
      '..XXXXX....XXXXX..'
    )],
    cap: [5, 4, pixels(
      '.........XXX..........',
      '......XXXrRrXXX.......',
      '....XXrrrrrrrrrXX.....',
      '...XrrwwrrrrrwwrrX....',
      '..XrrwrrrrrrwwwwrrX...',
      '.XrrrrrrrrrrrwwrrrRX..',
      '.XrrrrrrrXXXXXXXXXXX..',
      'XrrrrrXXXrrrrrrrrrrrXX',
      'XRRRXX...XXXXXXXXXXXXX',
      '.XXX..................'
    )]
  };

  // 以左肩为基准绘制手臂，另一侧镜像。持物、平举和上举时道具跟随握拳位置。
  const arms = {
    hold: [0,21,pixels(
      '.XX', 'XffXX.XXXX', 'XfffXCLLsD', 'XeffCssssD', '.XXXCCssDX', '....XXXXX'
    )],
    wave1: [-2,14,pixels(
      '...X', '.XXfXX', 'XffffX', 'XfffX', 'XffffX', '.XfeX', '.XCCXX',
      '.XLLLsXX', '..XLLsssXXXX', '...XsssssssD', '....XDDssssD', '.....XXXXXX'
    )],
    wave2: [-4,16,pixels(
      '..X', 'XXfXX', 'XffffXX', '.XffffX', '..XeefX', '...XCCXX',
      '...XLsLLXXXXXX','....XssssssssD','.....XDDDssssD','......XXXXXXX'
    )],
    talk1: [0,20,pixels(
      '..X', 'XXfX', 'XfffXXXXXX', '.XefCLLssD', '..XCCssssD', '...XDDssDX', '....XXXXX'
    )],
    talk2: [2,22,pixels(
      '...XXXXX', 'XXXLsssD', 'XffCLssD', 'XffCCsDX', '.XeXDDX', '..XXXX'
    )],
    stretch1: [-2,20,pixels(
      '.XX', 'XffXXXX', 'XfffCLLXXXXX', '.XfeCssLLssD', '..XXDDsssssD', '....XXXXXXX'
    )],
    stretch2: [0,15,pixels(
      '.XX', 'XffXX', 'XfffX', '.XfeX', '..XCCX', '..XLLsX',
      '...XLssX', '....XsssXX', '.....XsssD', '......XDsD', '.......XX'
    )]
  };
  const openMouth = pixels('mrrm','.mm.');
  const happyEyes = pixels('.X.......X.', 'X.X.....X.X');
  const heldItems = {
    glass: [-3,8,pixels(
      '...w','..waw..w','...w','XXXXXXX','XwwwwAX','Xw...AX','XwyyyaX',
      'XwayyyX','.XwygX','.XyygX','..XAX','...A','...w','..WWW','..XXX'
    )],
    flowers: [-5,11,pixels(
      '...uu...XX', '..uvtu.XwwX', '.XXutXXwywwX', 'XrrXwWWXwwX',
      'XwarXwwXWutX', '.XrXwywwXvu', 'uuvtXwwXtu', '.uvtuWWtu',
      '..XuWwwX', '...XuWX', '...rRRr', '...Rr.R', '...R..R'
    )],
    bouquet: [-5,11,pixels(
      '...uu...XX', '..uvtu.XrrX', '.XXutXXryrrX', 'XrrXrWrrXrrX',
      'XwarXrrXWutX', '.XrXryrrXvu', 'uuvtXrrXtu', '.uvtuWWtu',
      '..XuWwwX', '...XuWX', '...rRRr', '...Rr.R', '...R..R'
    )],
    balloon: [-11,0,pixels(
      '..XXX...XXX', '.XwrrXwXrrrX', 'XwrrrrXrrrrRX', 'XwrrrrrrrrrRX',
      'XrrrrrrrrrrRX', '.XrrrrrrrrRX', '..XrrrrrrRX', '...XrrrrRX', '....XrrRX',
      '.....XRX', '......X', '.....rRr', '......i', '......i', '.......i',
      '........i', '.........i', '..........i', '..........i', '...........i',
      '...........i','............i','............i'
    )]
  };

  // 默认形象仍适配手机的 30 × 36 网格。大屏为动作和道具预留 54 × 54，脚底中点不变。
  function drawPerson(ctx, x, y, scale, a, step = 0, left = false, blink = false, pose = 'normal', prop = 'none', happy = false) {
    const {hair:h, shirt:s, pants:p, hairstyle = 'short', outfit = 'pants'} = a;
    const D = shade(s,-.22);
    const paint = beginSprite(ctx, x, y, scale, 30, left, {
      ...palette, h, H:a.highlight || shade(h,.32), d:shade(h,-.29),
      s, L:shade(s,.39), D, p, P:shade(p,.23), q:shade(p,-.26),
      T:a.tie || palette.k,
      C:outfit === 'suit' || outfit === 'dress' ? palette.w : D
    });
    paint(leg, 9, step < 0 ? 26 : 28);
    paint(leg, 15, step > 0 ? 26 : 28);
    if (step) ctx.translate(0,-1);
    if (hairstyle === 'long') paint(longHair, 3, 15);
    if (hairstyle === 'twins') paint(ponytails, 0, 12);
    if (hairstyle === 'bun') paint(bun, 9, 1);

    const arm = outfit === 'suit' ? cuff : outfit === 'dress' ? puff : sleeve;
    const stretch = pose === 'stretch1' || pose === 'stretch2';
    const item = heldItems[prop], rightArm = arms[pose];
    const leftArm = stretch ? rightArm : item && arms.hold;
    if (!leftArm) paint(arm, 6, 23 - step);
    if (!rightArm) {
      ctx.save();
      ctx.translate(30,0);
      ctx.scale(-1,1);
      paint(arm, 6, 23 + step);
      ctx.restore();
    }
    paint(tops[outfit] || tops.pants, outfit === 'dress' ? 7 : 9, 21);

    paint(hairTop, 5, 6);
    paint(face, 5, 13);
    paint(fringe[hairstyle] || fringe.short, 5, 11);
    if (happy || pose === 'stretch2' || pose === 'wave2') paint(happyEyes, 10, 16);
    else if (blink) paint(blinkEyes, 9, 17);
    else paint(eyes, rightArm && !stretch ? 11 : 10, 16);
    if (pose === 'talk1' || pose === 'wave2') paint(openMouth, 13, 19);
    const ornament = ornaments[a.accessory];
    if (ornament) paint(ornament[2], ornament[0], ornament[1]);
    if (leftArm) paint(leftArm[2], leftArm[0], leftArm[1]);
    if (item) {
      const dx = pose === 'stretch1' ? -2 : 0;
      const dy = pose === 'stretch2' ? -6 : pose === 'stretch1' ? -1 : 0;
      paint(item[2], Math.max(-12, item[0] + dx), item[1] + dy);
    }
    if (rightArm) {
      ctx.translate(30,0);
      ctx.scale(-1,1);
      paint(rightArm[2], rightArm[0], rightArm[1]);
    }
    ctx.restore();
  }
  return {
    config, isLocalDebug, id, chars, clean, nameKey, validate,
    parseReset, readLocalReset, writeLocalReset, connect, sendJoin,
    colors, hairstyles, outfits, accessories, sides, randomLook, shade, drawPerson
  };
})();
