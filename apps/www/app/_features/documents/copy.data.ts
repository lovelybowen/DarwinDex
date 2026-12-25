import { privacyPolicy } from '@darwindex/ui/privacy'
import { termsOfUse } from '@darwindex/ui/terms'

export const documents = {
  privacy: privacyPolicy,
  terms: termsOfUse,
  credits: {
    sections: [
      {
        title: ['Animal information', '动物资料'],
        paragraphs: [
          [
            'Explore the animals from the walkthrough and featured cards in Animal Diversity Web, published by the University of Michigan Museum of Zoology. Each entry links to the author’s species account. The illustrations come from DarwinDex.',
            '想了解玩法演示和精选收藏里的动物？点击下方条目，阅读密歇根大学动物学博物馆 Animal Diversity Web 收录的物种介绍。署名对应原文作者，配图来自 DarwinDex。',
          ],
        ],
      },
      {
        title: ['Range maps', '分布地图'],
        paragraphs: [
          [
            'The overview map uses Natural Earth’s public domain Admin 0 Countries dataset at 1:50 million (version 5.1.1). We simplified the country outlines and combined land areas to create the base map.',
            '概览底图采用 Natural Earth 的 Admin 0 Countries 数据集（1∶5000 万，版本 5.1.1，公有领域）。我们简化了国家轮廓，合并陆地区域后绘制底图。',
          ],
          [
            'The shaded areas show a species’ broad range. For example, the domestic cat map summarizes the range by continent using the account by Nicolle Birch and Anna Toenjes. Shading does not indicate individual sightings or suitable habitat throughout a region.',
            '地图着色表示物种的大致分布。例如，家猫的分布示意参考 Nicolle Birch 和 Anna Toenjes 撰写的物种条目，按大洲概括。着色范围不表示玩家的发现地点，也不代表整个区域都适合该物种栖息。',
          ],
          [
            'Sources and permissions for additional species ranges are still under review.',
            '其他物种分布数据的来源和授权仍在核对中。',
          ],
        ],
      },
      {
        title: ['Artwork & samples', '插画与示例'],
        paragraphs: [
          [
            'The walkthrough follows a capybara from a camera shot to a pixel card. The featured cards use fictional names and discovery dates to show how a collection looks. These examples do not represent player submissions.',
            '玩法演示用水豚展示从拍摄到生成像素卡的过程。精选收藏中的发现者昵称和日期均为虚构，用于展示卡片效果，不对应真实玩家的扫描记录。',
          ],
          [
            'The capybara, mallard, European rabbit, common kingfisher and red fox card illustrations were created with OpenAI image generation. The DarwinDex wordmark, paw symbol, Dr. Lin and card frames are part of the app’s visual design.',
            '水豚、绿头鸭、穴兔、普通翠鸟和赤狐的卡片插画使用 OpenAI 图像生成工具制作。DarwinDex 字标、兽爪标志、林博士和卡框是产品的视觉设计元素。',
          ],
          [
            'Credits and usage rights for example photos, illustrations and backgrounds are still being checked.',
            '示例照片、插画和背景素材的署名与使用授权仍在核对中。',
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
            'If a credit is missing or incorrect, please send us the page and asset name, a link to the original work and the credit you recommend. For a rights concern, please also explain your connection to the work.',
            '如发现署名遗漏或有误，请告诉我们素材所在页面、素材名称、原始链接和建议署名。如涉及作品使用权，也请说明你与作品的关系。',
          ],
        ],
      },
    ],
  },
} as const
