export const supportEmail = 'support@darwindex.app'

// Website reader and H5 sign-in dialog use the same English / Chinese pairs.
export const privacyPolicy = {
  sections: [
    {
      title: ['Scope and account', '适用范围与账号'],
      paragraphs: [
        ['Last updated on December 25, 2026', '最后更新日期　2026 年 12 月 25 日'],
        ['Effective on January 1, 2027', '生效日期　2027 年 1 月 1 日'],
        [
          'The DarwinDex team operates the DarwinDex website and web app and is responsible for processing your personal information. This policy applies to users in the Asia-Pacific region. You can browse the website without an account. Registration and scanning are for adults in supported regions. If you believe a minor has submitted personal information, please contact us so we can investigate and arrange deletion.',
          'DarwinDex 团队运营 DarwinDex 官网和网页版应用，负责处理你的个人信息。本政策适用于亚太地区的用户。浏览官网无需注册。注册和扫描功能面向服务开放地区的成年人。如果你发现未成年人提交了个人信息，请联系我们核查并处理删除事宜。',
        ],
        [
          'We use your email address to send verification codes, sign you in and verify account deletion requests. Your first successful sign-in creates an account. Without an email address, you cannot sign in or scan. An email code verifies access to your mailbox, not your age.',
          '我们使用邮箱地址发送验证码，供你登录和验证注销请求。首次登录成功后，系统会创建账号。未提供邮箱将无法登录或扫描。邮箱验证码只能验证你能使用该邮箱，不能证明年龄。',
        ],
        [
          'We link your nickname, avatar, collection and progress to your account so you can access them across devices. We use the time zone recorded at registration to reset your daily scan allowance.',
          '我们将昵称、头像、收藏和探索进度与账号关联，方便你跨设备访问。系统按注册时记录的账号时区重置每日扫描次数。',
        ],
      ],
    },
    {
      title: ['Camera and AI', '相机与 AI 处理'],
      paragraphs: [
        [
          'Scanning requires camera access. The live preview stays on your device. When you tap SCAN, the app captures and uploads one photo. You can deny or revoke camera access in your browser and still view your collection.',
          '扫描需要相机权限。取景预览留在设备上，只有点击 SCAN 才会拍摄并上传一张照片。你可以在浏览器中拒绝或关闭相机权限，仍可查看已有收藏。',
        ],
        [
          'We process the photo to identify the animal and generate a pixel illustration. These steps may send the photo to AI service providers. Results can be inaccurate. Avoid including faces, addresses, license plates or other identifying details in the frame.',
          '我们使用照片识别动物并生成像素插画，处理过程中可能将照片发送给 AI 服务商。识别结果可能有误。请尽量避免拍到人脸、住址、车牌等可识别个人的信息。',
        ],
        [
          'You can view the original photo in your Dex after saving a card. Authorized administrators can inspect retained originals, including photos on pending cards, to investigate issues. We log these views.',
          '收藏卡片后，你可在图鉴中查看原照。为核查问题，授权管理员可查看系统仍保留的原照，包括待收藏卡的原照。系统会记录查看操作。',
        ],
      ],
    },
    {
      title: ['Optional location', '可选的定位权限'],
      paragraphs: [
        [
          'With your permission, the app requests latitude and longitude when you scan. If available in time, these coordinates are stored separately and linked to the observation to show you a private discovery marker. Precise locations can reveal your movements. Denying access or failing to obtain a location does not prevent scanning.',
          '经你允许，应用会在扫描时获取经纬度。如及时获取，坐标将单独保存并关联到这次观察，用于向你显示私人发现地点。精确位置可能透露你的行踪。拒绝定位或定位失败都不影响扫描。',
        ],
        [
          'The admin interface, shared cards and feedback records exclude these coordinates. Saving a marker sends no location to the identification service. Regional assistance is currently off. It would require separate notice, permission and approval and could use only a country or state/province name, never precise coordinates.',
          '管理界面、分享图和反馈记录均不包含系统保存的坐标。仅保存地点时，我们不向识别服务发送位置信息。目前未启用地区辅助识别。如果启用，须另行告知、取得你的单独许可并通过核验，且只可提供国家或省州名称，不发送坐标。',
        ],
        [
          'Turn off location access in your browser to stop future collection. This does not erase existing markers. To remove one, discard the pending card or delete the saved card.',
          '在浏览器中关闭定位权限即可停止后续采集。关闭权限不会清除已有标记。如需移除，请丢弃对应的待收藏卡或删除已收藏卡。',
        ],
      ],
    },
    {
      title: ['Sharing and feedback', '分享与反馈'],
      paragraphs: [
        [
          'When you share a card, the image includes your nickname, discovery date and illustration. It excludes the original photo and discovery location. The QR code opens our website. It does not grant access to your Dex. We cannot recall copies others have saved.',
          '你主动分享的卡图包含昵称、发现日期和像素插画，不含原照和发现地点。二维码只打开官网，不授予访问私人图鉴的权限。其他人已保存的图片无法撤回。',
        ],
        [
          'Authorized administrators use your feedback, any attached images and related card information to investigate and resolve issues. We strip location metadata from attachments. Text, landmarks and other details visible in an image can still reveal personal information. Please check before sending.',
          '授权管理员会使用你提交的反馈文字、所附图片和相关卡片信息排查和处理问题。系统会移除附件中的位置元数据，但画面里的文字、地标等仍可能暴露个人信息，请在发送前检查。',
        ],
      ],
    },
    {
      title: ['Browser storage', '浏览器存储'],
      paragraphs: [
        [
          'When you choose a language, the website and app share a language cookie that expires after one year. The app also uses browser storage to maintain your session, synchronize tabs and resume interrupted scans. It stores a reference to an uploaded photo for recovery, not an offline copy of the photo.',
          '你选择语言后，官网和应用通过有效期为一年的 Cookie 记住并同步语言偏好。应用还使用浏览器存储维持登录状态、同步标签页和恢复中断的扫描。恢复扫描时保存的是已上传照片的引用，不是离线原照。',
        ],
        [
          'You can clear site data in your browser. You may need to sign in again and reselect your language. Clearing site data does not delete your account or collection on our servers.',
          '你可以在浏览器中清除网站数据，之后可能需要重新登录和选择语言。清除本地数据不会删除服务器上的账号或收藏。',
        ],
      ],
    },
    {
      title: ['Retention and deletion', '保存与删除'],
      paragraphs: [
        [
          'A pending card keeps its original photo and any recorded location. Unless you discard or save the card first, it is saved automatically after 30 minutes. Saved cards, photos and locations stay together until you delete the card or account. You cannot delete just the photo or marker. An illustration set as your avatar has a separate copy that survives card deletion.',
          '待收藏卡会保留原照和已记录的地点。如未手动收藏或丢弃，成卡满 30 分钟后会自动入鉴。已收藏卡、原照和地点一起保留至删卡或注销，不能只删除原照或地点。用作头像的插画有独立副本，删卡不会删除这份头像。',
        ],
        [
          'Discarding a pending card removes access and starts deletion of the observation, photo and location. If a scan produces no card, we clear the original once the outcome is final. We keep necessary scan, cost and access records for troubleshooting, billing and security audits.',
          '丢弃待收藏卡后，该卡即不可访问，系统开始清理本次观察、照片和地点。扫描最终未成卡的，待处理结束、结果确定后清理原照。为排查故障、核对费用和安全审计，我们会保留必要的扫描、费用及访问记录。',
        ],
        [
          'To delete your account, open Profile, select Delete account, verify your email and confirm. The confirmation screen shows estimated cleanup dates. Access ends on confirmation. Online data and backup copies are cleared separately. Backups include saved cards and originals. When restoring data, we reapply deletions and access restrictions.',
          '如需注销，请进入「档案」，选择「注销账号」，验证邮箱后再确认。确认页会显示预计清理时间。确认后账号立即停止访问，在线数据和备份副本分别清理。备份包括已收藏卡和原照，恢复数据时会重新应用删除和权限变更。',
        ],
      ],
    },
    {
      title: ['Your rights and contact', '你的权利与联系渠道'],
      paragraphs: [
        [
          'You can view your collection in the Dex and edit your nickname or avatar in Profile. To request access, a copy, correction or deletion of personal information, withdraw consent or raise a concern, email us at ' +
            supportEmail +
            '. We may need to verify your identity. Please do not send passwords, verification codes or original photos.',
          '你可在图鉴中查阅收藏，在档案中修改昵称和头像。如需查阅、复制、更正或删除个人信息，撤回同意，或提出投诉，请发邮件至 ' +
            supportEmail +
            '。为保护账号安全，我们可能需要核实你的身份。请勿发送密码、验证码或原照。',
        ],
        [
          'Depending on applicable law, you may also request restriction of processing, object to processing, request data portability or lodge a complaint with your local data protection authority. Withdrawing consent does not affect the lawfulness of earlier processing based on that consent.',
          '根据适用法律，你还可要求限制处理、反对处理、请求转移个人信息，或向所在地的数据保护监管机构投诉。撤回同意不影响撤回前基于该同意进行的处理。',
        ],
        [
          'We publish changes to this policy on this page. If a change requires your consent, we will ask before processing your information for the new purpose.',
          '本政策如有更新，我们会在此公布。若变更需要取得你的同意，我们会在按新用途处理信息前征求你的同意。',
        ],
      ],
    },
  ],
} as const
