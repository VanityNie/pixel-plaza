# 像素广场 · Pixel Plaza

[打开大屏](https://vanitynie.github.io/pixel-plaza/) · [手机入场](https://vanitynie.github.io/pixel-plaza/join.html)

原生 HTML、CSS、Canvas 2D 和 MQTT over WebSocket。目录可直接发布，无需构建。浏览器从同一目录加载所有脚本，只有实时通信需要外部 MQTT 服务。

## 本地测试

仓库里的 `config.js` 只有密码占位符。要在本地联机，请在仓库外的测试副本中填入自己的 MQTT 客户端密码，再在该目录执行以下命令。不要提交填写过密码的文件。

```powershell
python -m http.server 8000
```

1. 在电脑打开 [大屏](http://localhost:8000/)，等到二维码下方显示「已连接」。
2. **同一台电脑测试**时，直接点二维码，在新标签页打开 [入场页](http://localhost:8000/join.html)。选择外观并填写昵称，点击「加入广场」。
3. **真机扫码**时，让电脑和手机连接同一局域网。用 `ipconfig` 查电脑的局域网 IPv4，例如 `192.168.1.23`。电脑上的大屏也要从 `http://192.168.1.23:8000/` 打开，再用手机扫码。二维码根据大屏地址生成，手机上的 `localhost` 只指向手机自己。确保局域网允许设备互访和访问电脑的 8000 端口。
4. 刷新大屏验证角色恢复。结束本地测试时在终端按 Ctrl+C。仅在可信网络中共享本目录。

## 发布到 GitHub Pages

1. 在仓库 **Settings → Pages** 选择 **GitHub Actions**。在 **Settings → Secrets and variables → Actions** 中配置仓库密钥 `PLAZA_MQTT_PASSWORD`，仅使用游戏专用 MQTT 账号的密码。
2. 推送到 `main` 或手动运行 **Actions → Publish Pixel Plaza**。发布任务只在临时站点目录中替换密码占位符，将静态文件上传至 Pages。仓库中始终保留占位符。
3. 密码变更后，更新仓库密钥并手动重新运行发布任务。页面运行时仍需将游戏密码交给浏览器，因此访问网站的人能读取它。不要将管理密钥用于此处。

参见 [GitHub Pages 自定义工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。

## 当前 EMQX Cloud Serverless 配置

当前项目使用杭州 Serverless 实例。两端读取同一份 `config.js`，本地测试也会连接该云实例，不会回退到公共 Broker。大屏和手机同时打开时，提交的测试角色会出现在所有订阅同一主题的大屏上。

| 配置项 | 当前值 |
| --- | --- |
| WebSocket over TLS | `wss://xe2ac023.ala.cn-hangzhou.emqxsl.cn:8084/mqtt` |
| MQTT 用户名 | `plaza_25a8c3608d` |
| 唯一入场主题 | `pixel-plaza/9971b83a4610ce7dc2292e74/join` |

「访问控制 → 客户端授权 → 用户名」下有两条游戏账号专用规则。第一条允许上述精确主题的发布和订阅，第二条拒绝 `#` 的发布和订阅。保留此顺序。如更换活动主题，请先修改控制台中这个账号的允许规则，再修改 `config.js` 的 `topic` 并重新发布。请勿更改「全部用户」下的权限来配置游戏。

**静态前端的游戏密码对网站访客可见。** 访客可自行连接该主题、发送消息或读取昵称和台词，请避免敏感内容。活动结束后在「访问控制 → 客户端认证」删除或改密该游戏账号。改密后需同步更新仓库密钥并重新发布。不要将部署 API 的 App ID、App Secret 或控制台登录凭据填进项目，网页无需调用管理 API。

如果网站正常加载但无法入场，检查大屏是否显示「已连接」，两端网络能否访问 8084 端口，以及授权规则中的主题是否与配置完全相同。详见 [Serverless 连接指南](https://docs.emqx.com/zh/cloud/latest/deployments/port_guide_serverless.html)、[客户端认证](https://docs.emqx.com/zh/cloud/latest/deployments/default_auth.html) 和 [客户端授权](https://docs.emqx.com/zh/cloud/latest/deployments/default_authz.html)。

## 使用与行为

- `index.html` 打开后订阅 Topic，连接中断时自动重连。大屏可隐藏或显示二维码、进入全屏、确认后清空本机角色。初次演示的五位村民不计入观众人数，第一位观众入场或清场后自动退出。需要纯空场时把 `showVillagers` 设为 `false`。
- `join.html` 支持三组颜色、五种配饰选项及随机装扮。昵称必填且最多 10 字，台词最多 20 字。只在提交时建立短连接，发送一条 QoS 1、非保留 JSON，收到 Broker 确认后关闭连接。两次提交至少间隔 2 秒。
- **先开大屏，再让观众发送。** 「发送成功」表示 Broker 已确认接收，手机不会等待大屏回执。大屏离线期间的提交不会自动补发。大屏按 ID 去重，忽略格式不符、超过 2 KB 或标记为保留投递的消息。
- 人数表示本屏保留的观众角色数。手机关掉后角色仍会散步。每次新的成功提交生成一个角色，同一个人可以再次加入。超过 150 人时最早加入的角色会移出，拥挤时轮换显示昵称。
- 角色资料按站点、浏览器和 Topic 存在大屏的 `localStorage` 内。刷新后恢复外观、昵称和台词，行走位置与冒泡计时重新生成。不同大屏各自运行，清场只影响当前屏的本地存档。浏览器禁止存储时仅本次页面有效。
- 消息只含入场资料，不传坐标。实际字节数随昵称、台词与编码变化。

```json
{
  "id": "8a4e65403fac8970f5ce2fa3",
  "name": "小麦",
  "msg": "大家好！",
  "appearance": {
    "hair": "#f4c451",
    "shirt": "#ed5650",
    "pants": "#384262",
    "accessory": "sprout"
  },
  "ts": 1700000000000
}
```

## 本地依赖与来源

- [MQTT.js 5.18.1 官方 npm 包](https://registry.npmjs.org/mqtt/-/mqtt-5.18.1.tgz)中的 `package/dist/mqtt.min.js`。也可[直接下载同版本文件](https://cdn.jsdelivr.net/npm/mqtt@5.18.1/dist/mqtt.min.js)。
- [QRCode.js 原作者仓库](https://github.com/davidshimjs/qrcodejs)中的 [qrcode.min.js 固定版本](https://raw.githubusercontent.com/davidshimjs/qrcodejs/04f46c6a0708418cb7b96fc563eacae0fbf77674/qrcode.min.js)。
- 两份脚本已随项目提供，运行时无需从 CDN 下载。校验值与许可见 [THIRD-PARTY.txt](./THIRD-PARTY.txt)。
