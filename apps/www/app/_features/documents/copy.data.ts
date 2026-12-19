export const documents = {
  privacy: {
    intro: [
      'What happens to your photos, where your discoveries are stored and who can see them.',
      '照片如何使用、发现记录保存在哪里，以及谁能查看这些资料。',
    ],
    sections: [
      {
        title: ['Your account', '你的账号'],
        paragraphs: [
          [
            'You can browse the website without signing in. To start scanning, sign in with an email code. We use your email to connect you to your collection across devices. Your account time zone sets the daily scan reset.',
            '无需登录即可浏览官网。正式扫描前，请使用邮箱验证码登录。使用同一个邮箱，你可以在不同设备上查看自己的收藏。每日扫描次数按账号时区重置。',
          ],
          [
            'Your profile includes a nickname, avatar and collection progress. Your nickname appears on cards you choose to share.',
            '个人资料包括昵称、头像和收藏进度。你主动分享的卡片上会显示昵称。',
          ],
        ],
      },
      {
        title: ['Camera & photos', '相机与照片'],
        paragraphs: [
          [
            'The camera preview stays on your phone. When you tap SCAN, your phone sends one photo. We use AI services to identify the animal and create a pixel illustration from the photo.',
            '取景预览只在手机或平板上显示。点击 SCAN 后，设备会提交一张照片。我们使用 AI 服务识别动物，并根据照片生成像素插画。',
          ],
          [
            'A saved card keeps its original photo. You can view it from your Dex. Authorized administrators can inspect retained originals, including photos on pending cards. We log that access.',
            '入鉴后，原照和卡片一起保存。你可以在图鉴中回看原照。授权管理员可查看仍保留的原照，包括待收藏卡的照片。系统会记录查看操作。',
          ],
        ],
      },
      {
        title: ['Optional location', '可选的定位权限'],
        paragraphs: [
          [
            'You can scan without location access. If you allow it, the discovery location is stored with the observation. Only you can see your saved marker. The admin interface, exported card and feedback record do not include those coordinates.',
            '不开启定位也能扫描。允许定位后，发现地点会随本次观察保存，只有你能看到位置标记。管理页面、导出的卡片和反馈记录均不包含这些坐标。',
          ],
          [
            'Regional assistance needs separate permission and approval. Saving a location alone sends no location to the identification service. Only a country or state/province name may be sent for approved assistance, never coordinates.',
            '地区辅助识别需要单独告知、许可和核准。仅保存地点时不向识别服务发送位置。核准前不外发地区，获准后也只能发送国家或省州名，不发送坐标。',
          ],
          [
            'A landmark or a sign in a photo can still reveal where you were. Check the frame before you scan.',
            '照片里的地标或招牌仍可能透露所在地点。扫描前，请留意取景范围。',
          ],
        ],
      },
      {
        title: ['Sharing & feedback', '分享与反馈'],
        paragraphs: [
          [
            'A shared card includes your nickname, discovery date and pixel artwork. It leaves out your original photo and location. Its QR code opens the website and gives no access to your private Dex.',
            '分享图片包含昵称、发现日期和像素插画，不含原照和发现地点。图片二维码指向官网，收图人无法通过它访问你的私人图鉴。',
          ],
          [
            'Feedback goes to authorized administrators. We remove location metadata from attached images. Check screenshots for personal details before you send them.',
            '反馈仅供授权管理员查看。系统会移除附件中的位置元数据。发送前，请检查截图里是否有个人信息。',
          ],
        ],
      },
      {
        title: ['Retention & deletion', '数据保留与删除'],
        paragraphs: [
          [
            'Saved cards, photos and recorded locations stay together until you delete the card or your account. You cannot remove just the photo or location. An illustration used as an avatar keeps a separate copy.',
            '已收藏的卡片、照片和记录的地点一起保存，直到你删除卡片或账号。照片和地点不能单独删除。用作头像的插画会保留独立副本。',
          ],
          [
            'Discarding a pending card removes the observation, original and saved location. If a scan ends without a card, the original is cleared once processing is final. Necessary scan and cost records remain.',
            '丢弃待收藏卡时，本次观察、原照和已保存的地点会一起清除。如果扫描最终没有成卡，处理结束后会清理原照。保留必要的扫描和费用记录。',
          ],
          [
            'To delete your account, verify your email and confirm deletion. Access ends on confirmation. Backups include saved cards and original photos. When restoring a backup, we reapply deletions and access changes. Copies of images already saved by others cannot be recalled.',
            '删除账号前需要验证邮箱，再确认删除。确认后账号即停止访问。备份包含已收藏卡及原照。恢复备份时会重新应用删除和权限变更。其他人已经保存的图片无法撤回。',
          ],
        ],
      },
      {
        title: ['Privacy questions', '隐私问题'],
        paragraphs: [
          [
            'For a data or deletion inquiry, leave out passwords, codes and original photos.',
            '咨询数据或删除问题时，请勿发送密码、验证码或原照。',
          ],
        ],
      },
    ],
  },
  terms: {
    intro: [
      'How to join, scan animals and look after your collection.',
      '了解如何加入、扫描动物和管理自己的收藏。',
    ],
    sections: [
      {
        title: ['Who can play', '谁可以参与'],
        paragraphs: [
          [
            'DarwinDex is for adults. You must meet the eligibility requirements in your region to register and scan. Read the Privacy Policy and Terms of Use before confirming eligibility.',
            'DarwinDex 面向成年人。注册和正式扫描前，你需要符合所在地区的准入条件。请先阅读隐私政策和用户协议，再确认自己符合条件。',
          ],
          [
            'Use an email address you control. Your first successful sign-in creates your account. Keep sign-in codes private. Email verification alone does not establish age.',
            '使用自己掌握的邮箱登录，首次验证成功后创建账号。请妥善保管验证码。邮箱验证本身不能确认年龄。',
          ],
        ],
      },
      {
        title: ['Exploring responsibly', '负责任地探索'],
        paragraphs: [
          [
            'Keep your distance from wildlife and respect local rules, other people and private property. Frame one animal at a time. Avoid capturing people or private information.',
            '与野生动物保持距离，遵守当地规定，尊重他人隐私和私人财产。每次对准一只动物，避免拍到他人或私人信息。',
          ],
          [
            'The scanner uses your phone’s rear camera and a live internet connection. You can decline location access and still scan.',
            '扫描需要后置相机和网络。拒绝定位不影响扫描。',
          ],
        ],
      },
      {
        title: ['Scans & limits', '扫描次数与限制'],
        paragraphs: [
          [
            'Play is free. You start with five scans per day. Scans refresh at midnight in your account time zone. If you run out, you can still browse your Dex.',
            '游戏免费。每天初始有 5 次扫描机会，按账号时区在午夜恢复。次数用尽后，仍可以浏览图鉴。',
          ],
          [
            'A blurry image, an empty frame, an unclear subject or a species outside the catalog uses one scan. If collection is paused for the species or a technical failure is confirmed, the scan is returned. The scan is credited on the day the failure is confirmed.',
            '照片模糊、没有动物、主体不明或物种未收录时，会消耗 1 次机会。若物种暂停收集或最终确认技术故障，系统会返还本次机会。跨日时在确认日补发。',
          ],
        ],
      },
      {
        title: ['Saving your cards', '保存收藏卡'],
        paragraphs: [
          [
            'Choose Save to Dex to keep a new card. If you leave it pending, it saves automatically 30 minutes after the card is created, even if you close the browser.',
            '点击存入图鉴即可保留新卡。卡片生成后满 30 分钟仍待收藏时，系统会自动入鉴，即使你已关闭浏览器。',
          ],
          [
            'Confirming Discard removes the pending card, photo and saved location. Discarding a card does not return a scan.',
            '确认丢弃会移除待收藏卡、原照和已保存的地点。丢弃不退还扫描次数。',
          ],
        ],
      },
      {
        title: ['Identifications & ratings', '识别与评分'],
        paragraphs: [
          [
            'Identifications and generated illustrations can contain mistakes. Rarity describes how hard a species is to collect in the game. It does not indicate conservation status. Stats and levels are game features.',
            '识别结果与生成的插画可能有误。稀有度表示游戏中的收集难度，与物种保护等级无关。属性和等级仅用于游戏。',
          ],
          [
            'If a result looks wrong, open Feedback from the card menu or your Profile. Sending feedback does not automatically change the card or return a scan.',
            '发现问题可在卡片菜单或个人资料中提交反馈。提交反馈不会自动修改卡片或返还次数。',
          ],
        ],
      },
      {
        title: ['Sharing & contact', '分享与联系'],
        paragraphs: [
          [
            'Share only saved card images you have the right to use. Check the illustration, nickname and date first. Shared images exclude your original and location. Deleting a card or changing your nickname cannot update copies others have saved.',
            '只分享你有权使用的已入鉴卡片图片。请先核对插画、昵称和发现日期。分享图不含原照和地点。删除卡片或更改昵称无法更新他人保存的图片。',
          ],
        ],
      },
    ],
  },
  credits: {
    intro: [
      'Meet the sources behind the animal information, illustrations and type in DarwinDex.',
      '了解 DarwinDex 使用的动物资料、插画与字体。',
    ],
    sections: [
      {
        title: ['Animal information', '动物资料'],
        paragraphs: [
          [
            'The domestic cat (Felis catus) example draws on the species account by Nicolle Birch and Anna Toenjes for the University of Michigan’s Animal Diversity Web.',
            '家猫（Felis catus）示例参考了 Nicolle Birch 和 Anna Toenjes 为密歇根大学 Animal Diversity Web 撰写的物种条目。',
          ],
        ],
      },
      {
        title: ['Range maps', '分布地图'],
        paragraphs: [
          [
            'The cat example summarizes the species account at the continent level. A shaded area shows a broad range. It does not show a player’s location or imply that every part of that area is suitable habitat.',
            '家猫示例按大洲概括原始条目中的分布信息。着色表示大致分布范围，不代表玩家的发现地点，也不表示整个区域都适合家猫栖息。',
          ],
          [
            'The app’s overview map uses simplified land and country outlines from Natural Earth, Admin 0 Countries 1:50m v5.1.1 (public domain). These outlines are separate from species range data.',
            '应用概览底图使用 Natural Earth 的 Admin 0 Countries 1:50m v5.1.1（公有领域），简化了陆地与国家轮廓。物种分布数据另行核对。',
          ],
          [
            'The final map datasets, editions, permissions and adaptation credits are still being checked.',
            '正式地图的数据集、版本、许可及改编署名仍待核对。',
          ],
        ],
      },
      {
        title: ['Artwork & samples', '插画与示例'],
        paragraphs: [
          [
            'The DarwinDex wordmark, paw symbol, Dr. Lin and card frames are part of this design preview. The featured gallery uses demonstration images. The mallard, rabbit, kingfisher and fox illustrations were generated with OpenAI image generation for this preview.',
            'DarwinDex 字标、兽爪标志、林博士和卡框用于本次设计预览。精选区使用演示图片，其中绿头鸭、穴兔、翠鸟和赤狐插画由 OpenAI 图像生成工具制作。',
          ],
          [
            'Publication credits and permissions for the example photography, illustrations and background art are pending review.',
            '示例照片、插画和背景素材的正式署名与授权仍待审核。',
          ],
        ],
      },
      {
        title: ['Type & licenses', '字体与许可'],
        paragraphs: [],
      },
      {
        title: ['Credit corrections', '更正署名'],
        paragraphs: [
          [
            'If you notice a missing credit, please include the name of the asset and a link to its source when you contact us.',
            '如果发现遗漏的署名，请在联系时附上素材名称和来源链接。',
          ],
        ],
      },
    ],
  },
} as const
