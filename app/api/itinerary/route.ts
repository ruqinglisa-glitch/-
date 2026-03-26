import Anthropic from '@anthropic-ai/sdk';
import { NextRequest } from 'next/server';

const client = new Anthropic();

export async function POST(req: NextRequest) {
  const { origin, destination, days, startDate } = await req.json();

  if (!origin || !destination) {
    return Response.json({ error: '出发地和目的地不能为空' }, { status: 400 });
  }

  const dayCount = Number(days) || 3;
  const dateInfo = startDate ? `出发日期：${startDate}` : '';

  const prompt = `你是一位专业的旅行规划师。请为以下行程制定详细的旅游计划：

出发地：${origin}
目的地：${destination}
行程天数：${dayCount}天
${dateInfo}

请以JSON格式返回行程，结构如下：
{
  "summary": "行程概述（1-2句话）",
  "highlights": ["亮点1", "亮点2", "亮点3"],
  "days": [
    {
      "day": 1,
      "date": "第一天",
      "theme": "当天主题",
      "morning": { "activity": "上午活动", "description": "详细描述", "tips": "小贴士" },
      "afternoon": { "activity": "下午活动", "description": "详细描述", "tips": "小贴士" },
      "evening": { "activity": "晚上活动", "description": "详细描述", "tips": "小贴士" },
      "meals": { "breakfast": "早餐推荐", "lunch": "午餐推荐", "dinner": "晚餐推荐" },
      "transport": "交通建议"
    }
  ],
  "hotelArea": "推荐住宿区域（用于酒店搜索，直接填目的地城市或区域名，如：杭州西湖区）",
  "tips": ["实用贴士1", "实用贴士2", "实用贴士3"],
  "budget": { "min": 预算下限（人均，元）, "max": 预算上限（人均，元） }
}

只返回JSON，不要包含任何其他文字或markdown标记。`;

  const stream = client.messages.stream({
    model: 'claude-sonnet-4-6',
    max_tokens: 4096,
    messages: [{ role: 'user', content: prompt }],
  });

  const encoder = new TextEncoder();

  const readable = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of stream) {
          if (
            chunk.type === 'content_block_delta' &&
            chunk.delta.type === 'text_delta'
          ) {
            controller.enqueue(encoder.encode(chunk.delta.text));
          }
        }
      } catch (err) {
        controller.error(err);
      } finally {
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
