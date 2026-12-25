export const questions = [
  {
    question: ['Is DarwinDex free?', 'DarwinDex 免费吗？'],
    answer: [
      'Yes. You start with five free scans a day. They refresh at midnight in your account’s time zone. You can still browse your Dex when you run out.',
      '免费。每天初始有 5 次扫描机会，按账号时区在午夜恢复。次数用完后，仍可浏览图鉴。',
    ],
  },
  {
    question: ['How do I get started?', '如何开始探索？'],
    answer: [
      'Open DarwinDex in a phone or tablet browser. No download needed. Scanning is for adults who meet local age requirements. Sign in with an email code and allow camera access.',
      '用手机或平板浏览器打开即可，无需下载。扫描功能面向符合当地年龄要求的成年人。用邮箱验证码登录，允许使用相机就能开始。',
    ],
  },
  {
    question: ['Can I scan my pets?', '可以扫描自己的宠物吗？'],
    answer: [
      'Yes. Point the camera at one pet and tap SCAN. You’ll get a card if the species is recognized and open for collection. Scans use live photos only. Previewing the shot costs nothing.',
      '可以。对准一只宠物，点击 SCAN 实时拍摄。识别成功且物种开放收集，就能生成收藏卡。暂不支持相册导入，仅取景不会上传照片或扣次数。',
    ],
  },
  {
    question: ['Can we explore as a family?', '可以和孩子一起探索吗？'],
    answer: [
      'Adults sign in and take photos. Children can spot animals, guess their names and look through the cards together with you.',
      '目前由符合当地年龄要求的成年人登录和拍摄。孩子可以帮忙找动物、猜名字，再和你一起读卡片上的小知识。',
    ],
  },
  {
    question: ['What happens to my photos?', '拍摄的照片会被保存吗？'],
    answer: [
      'A live preview stays on your device. When you submit a scan, the photo is uploaded for identification and saved with the scan. See the Privacy Policy below for retention and deletion details.',
      '仅取景不会上传照片。提交扫描后，原照会上传用于识别，并随扫描记录保存。保存和删除规则见页底的隐私政策。',
    ],
  },
  {
    question: ['Does a shared card show my location?', '分享卡片会公开我的位置吗？'],
    answer: [
      'The shared image shows your nickname and discovery date. It leaves out the original photo, map and coordinates. The QR code opens this website.',
      '分享图会显示昵称和发现日期，不含原照、地图或坐标。扫描图上的二维码会打开官网。',
    ],
  },
  {
    question: ['How can we watch without disturbing wildlife?', '怎样观察才不会打扰动物？'],
    answer: [
      'Keep your distance. Never feed or chase an animal for a photo. If it moves away, let it go and talk about what you saw.',
      '留在远处观察，不追赶、不投喂。它走远了，就放下手机，一起聊聊刚才看到了什么。',
    ],
  },
  {
    question: ['Does an unsuccessful scan count?', '没识别出来也会扣次数吗？'],
    answer: [
      'Yes, if the photo is blurry, shows no clear animal or shows a species outside the catalog. Try a steady shot of one animal. You get the scan back if collection is paused for that species or a technical failure is confirmed.',
      '画面模糊、没有动物、主体不明或物种未收录，都会扣 1 次。建议对准一只动物，等画面清晰再拍。若物种暂停收集或确认是技术故障，系统会返还这次机会。',
    ],
  },
] as const
