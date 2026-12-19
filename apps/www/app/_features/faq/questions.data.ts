export const questions = [
  {
    question: ['Is DarwinDex free?', 'DarwinDex 免费吗？'],
    answer: [
      'Yes. You start with five free scans a day. Your daily scans refresh at midnight in the time zone set when you register. You can still browse your Dex when you run out.',
      '免费。每天初始有 5 次扫描机会，按注册时确定的账号时区在午夜恢复。次数用完后，你仍然可以浏览图鉴。',
    ],
  },
  {
    question: ['Who can play?', '谁可以玩？'],
    answer: [
      'DarwinDex is for adults. You can explore this website without an account. To scan animals, you’ll need to meet the age requirements where you live and sign in.',
      'DarwinDex 面向成年人。浏览官网无需账号，正式扫描前需要符合所在地区的准入条件并登录。',
    ],
  },
  {
    question: ['Do I need to install an app?', '需要安装 App 吗？'],
    answer: [
      'No download needed. Open DarwinDex in a phone or tablet browser with an internet connection. Scanning uses your rear camera. If the camera won’t open, try your phone’s default browser.',
      '无需下载。用联网手机或平板的浏览器打开，允许使用后置相机即可。如果无法打开相机，可以试试系统浏览器。',
    ],
  },
  {
    question: ['How do I sign in?', '如何登录？'],
    answer: [
      'Enter your email address and the code we send you. Your first successful sign-in creates your account. Use the same email on another phone to see your collection.',
      '输入邮箱地址和收到的验证码，首次验证成功后会自动创建账号。换设备后，用同一邮箱登录就能看到自己的收藏。',
    ],
  },
  {
    question: ['Can I use a photo from my gallery?', '可以从相册选择照片吗？'],
    answer: [
      'Animal scans use the live camera only. Frame an animal and tap SCAN to take and send one photo. Just looking through the camera won’t upload a photo or use a scan.',
      '扫描动物只能实时拍摄。对准动物，点 SCAN 拍摄并提交一张照片。仅取景不会上传照片，也不消耗扫描次数。',
    ],
  },
  {
    question: ['Can I scan my pets?', '可以扫描自己的宠物吗？'],
    answer: [
      'Yes. Try your cat or dog. Frame one pet at a time. You can collect a card if DarwinDex recognizes the species and it’s open for collection.',
      '可以试试家里的猫或狗。每次对准一只，成功识别且物种开放收集时就能生成收藏卡。',
    ],
  },
  {
    question: ['What if the scan doesn’t identify my animal?', '没能识别出动物怎么办？'],
    answer: [
      'Try a clear, steady shot of one animal. Empty, blurry or ambiguous shots use one scan, as do species outside the catalog. If collection is paused for that species or a technical failure is confirmed, you get the scan back.',
      '试着对准一只动物，保持画面清晰稳定。没有动物、照片模糊、主体不明或物种尚未收录时，会消耗 1 次扫描机会。如果该物种已暂停收集，或最终确认是技术故障，系统会返还这次机会。',
    ],
  },
  {
    question: ['Who can see my photos?', '谁能看到我的照片？'],
    answer: [
      'We use your photo to identify the animal and draw its card. The original stays with your saved card until you delete the card or your account. Authorized administrators can view retained originals. Your original photo stays off the shared card.',
      '我们用照片识别动物并绘制插画。原照随收藏卡一起保留，直到你删除卡片或账号。授权管理员可以查看仍保留的原照。分享的卡片图片里没有原照。',
    ],
  },
  {
    question: ['Do I need to share my location?', '必须开启定位吗？'],
    answer: [
      'No. You can scan without sharing your location. Saving a discovery location and using a region to help identify an animal need separate permissions. Only you see your saved marker. Shared cards leave out coordinates.',
      '不开定位也能扫描。保存发现地点和用地区辅助识别分别授权。只有你能看到记录的地点，分享的卡片图片不包含坐标。',
    ],
  },
  {
    question: ['Can I share my collection?', '可以分享我的收藏吗？'],
    answer: [
      'You can share an individual card as an image once it’s in your Dex. It includes your nickname and pixel illustration. The QR code opens the DarwinDex website. The image leaves out your photo and location, and gives no access to your Dex.',
      '入鉴后可以分享单张卡片图片，图片中有你的昵称和像素插画。扫码会打开官网。图片中没有原照和发现地点，收图人也无法打开你的私人图鉴。',
    ],
  },
] as const
