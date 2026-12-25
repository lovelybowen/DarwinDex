import { supportEmail } from './privacy'

export const termsOfUse = {
  sections: [
    {
      title: ['Eligibility and account', '适用范围与账号'],
      paragraphs: [
        ['Last updated on December 25, 2026', '最后更新日期　2026 年 12 月 25 日'],
        ['Effective on January 1, 2027', '生效日期　2027 年 1 月 1 日'],
        [
          'These terms govern your use of the DarwinDex website and web app operated by the DarwinDex team in the Asia-Pacific region. You can browse the website without signing in. To register and scan, you must be an adult and meet the eligibility requirements where you live.',
          '本协议适用于你在亚太地区使用 DarwinDex 团队运营的官网和网页版应用。浏览官网无需登录。注册和扫描仅面向符合所在地准入条件的成年人。',
        ],
        [
          'Before requesting a sign-in code, read and agree to these terms and the Privacy Policy. Use an email address you control. Your first successful sign-in creates your account. A code verifies access to your mailbox, not your age.',
          '申请登录验证码前，请阅读并同意《用户协议》和《隐私政策》。请使用你本人可控的邮箱，首次登录成功后，系统会创建账号。邮箱验证码只能验证你能使用该邮箱，不能证明年龄。',
        ],
        [
          'Keep your codes private. If you suspect someone else has accessed your account, secure your email account and contact us promptly.',
          '请勿将验证码告诉他人。如发现账号可能被他人使用，请及时保护邮箱安全并联系我们。',
        ],
      ],
    },
    {
      title: ['Responsible use', '拍摄与使用规范'],
      paragraphs: [
        [
          'Keep a safe distance from wildlife. Do not chase, bait or disturb animals to get a photo. Follow local rules and respect private property. Only submit photos you have the right to take and use. Avoid capturing faces, addresses or other private details.',
          '请与野生动物保持安全距离，不要为拍照追逐、诱引或惊扰动物。遵守当地规定，尊重私人空间。请只提交你有权拍摄和使用的照片，避免拍到人脸、住址等私人信息。',
        ],
        [
          'Scanning requires an internet connection and a rear camera. Frame one animal and tap SCAN to take and submit a live photo. The app does not accept photo library uploads. Location access is optional.',
          '扫描需要网络连接和后置相机。对准一只动物，点击 SCAN 即可实时拍摄并提交照片。暂不支持从相册导入。拒绝定位不影响扫描。',
        ],
        [
          'Do not access another person’s account or private collection without permission, bypass scan limits or interfere with the service.',
          '请勿擅自访问他人的账号或私人图鉴、绕过扫描次数限制，或干扰服务正常运行。',
        ],
      ],
    },
    {
      title: ['Daily scans', '免费次数与返还'],
      paragraphs: [
        [
          'DarwinDex is free to play. You start with five scans a day. Your allowance resets at midnight in the time zone recorded at registration. Check Profile for your remaining scans. You can still browse your Dex when you run out.',
          'DarwinDex 免费提供，每天初始有 5 次扫描机会，按注册时记录的账号时区在午夜重置。你可在「档案」查看剩余次数。次数用完后仍可浏览图鉴。',
        ],
        [
          'Previewing a shot uses no scans. We reserve one scan when we receive a complete submission. If we pause scanning and do not accept your submission, it costs no scans. Automatic retries of the same submission do not use another scan.',
          '仅取景不扣次数。系统完整接收一次提交后，会预占 1 次机会。平台暂停扫描期间，未受理的提交不扣次数。同一次提交的系统自动重试不会重复扣次。',
        ],
        [
          'A scan counts even if the image is blurry, no animal is visible, the subject cannot be identified reliably or the species is outside the catalog.',
          '即使未生成卡片，画面模糊、没有动物、主体不明确、无法可靠识别或物种尚未收录，仍会消耗 1 次机会。',
        ],
        [
          'We return one scan if collection is paused for the species or a system or AI error causes a confirmed final failure. A timeout alone does not establish failure. If we confirm the result on a later day, the extra scan is available only on that day.',
          '若该物种暂停收集，或系统、AI 服务发生故障且最终确认扫描失败，系统会返还 1 次机会。等待超时不代表最终失败。若跨日才确认，系统会在确认当天补发，仅当天有效。',
        ],
      ],
    },
    {
      title: ['Saving and discarding', '收藏与丢弃'],
      paragraphs: [
        [
          'Each scan creates at most one card. Select SAVE TO DEX to keep it immediately. If you take no action, the card is saved automatically 30 minutes after creation. Closing your browser or signing in again does not restart the timer.',
          '一次扫描最多生成一张卡片。点击「保存到图鉴」可立即收藏。若未手动收藏或丢弃，系统会在卡片生成满 30 分钟后自动入鉴。关闭浏览器或重新登录不会重置计时。',
        ],
        [
          'Discarding does not refund a scan. Once you confirm, you lose access to the pending card and we begin removing the observation, original photo and any saved location.',
          '丢弃待收藏卡不会返还扫描次数。确认后，你将无法再访问这张卡，系统会开始清理本次观察、原照和已保存的地点。',
        ],
      ],
    },
    {
      title: ['AI and ratings', '识别与评分'],
      paragraphs: [
        [
          'AI identifications and generated illustrations can be wrong. Do not rely on them to decide whether an animal is safe to approach or handle. Rarity reflects how difficult a species is to collect in the game, not its conservation status. Stats and levels are game features.',
          'AI 识别结果和生成的插画可能有误。请勿据此判断能否靠近或触碰动物。稀有度表示游戏内的收集难度，不代表物种保护等级。属性和等级仅用于游戏。',
        ],
        [
          'If a result looks wrong, use Feedback in the card menu or Profile. Sending feedback does not automatically change a card or return a scan.',
          '如发现识别有误，可通过卡片菜单或「档案」中的「反馈」提交问题。提交反馈不会自动修改卡片或返还次数。',
        ],
      ],
    },
    {
      title: ['Photos and sharing', '照片与卡片分享'],
      paragraphs: [
        [
          'We use submitted photos to identify animals and generate illustrations. Saved cards retain the original photo. Authorized administrators can review retained originals, including those on pending cards. We log these views. The Privacy Policy explains how we handle your photos and location.',
          '我们使用你提交的照片识别动物并生成插画。收藏卡片时会一并保留原照。授权管理员可查看仍保留的原照，包括待收藏卡的原照，系统会记录查看操作。照片和位置的处理方式详见《隐私政策》。',
        ],
        [
          'Share only images of your own saved cards that you have the right to use. Check the illustration, nickname and discovery date before sharing. The image excludes your original photo and location. Changing your nickname or deleting your card or account cannot change or recall copies others have saved.',
          '请只分享你本人已收藏且有权使用的卡图。分享前请核对插画、昵称和发现日期。分享图不含原照和发现地点。修改昵称、删卡或注销账号，都无法更改或撤回他人已保存的图片。',
        ],
      ],
    },
    {
      title: ['Account closure and contact', '注销、更新与联系'],
      paragraphs: [
        [
          'Signing out keeps your account and collection. To delete your account, open Profile, select Delete account, verify your email and confirm. Verification alone does not delete the account. Confirmation ends access immediately and starts the cleanup described in the Privacy Policy.',
          '退出登录会保留账号和收藏。如需注销，请在「档案」中选择「注销账号」，验证邮箱后再确认。仅验证邮箱不会注销账号。确认后账号立即停止访问，系统会按《隐私政策》说明的方式清理数据。',
        ],
        [
          'We publish revisions here with the date of the last update and the effective date. For questions about these terms or your account, contact the DarwinDex team at ' +
            supportEmail +
            '. Please do not send verification codes or original photos.',
          '本协议如有修订，我们会在此公布更新内容、最后更新日期和生效日期。如对协议或账号有疑问，请联系 DarwinDex 团队，邮箱为 ' +
            supportEmail +
            '。请勿发送验证码或原照。',
        ],
      ],
    },
  ],
} as const
