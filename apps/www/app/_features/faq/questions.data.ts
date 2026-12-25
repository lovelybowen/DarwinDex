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
    question: ['Does an unsuccessful scan count?', '没识别出来也会扣次数吗？'],
    answer: [
      'Yes, if the photo is blurry, shows no clear animal or shows a species outside the catalog. Try a steady shot of one animal. You get the scan back if collection is paused for that species or a technical failure is confirmed.',
      '画面模糊、没有动物、主体不明或物种未收录，都会扣 1 次。建议对准一只动物，等画面清晰再拍。若物种暂停收集或确认是技术故障，系统会返还这次机会。',
    ],
  },
] as const
