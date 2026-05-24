import { query } from "@anthropic-ai/claude-agent-sdk";
import { NextRequest } from "next/server";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

function shouldForceCloudMode(message: string) {
  return /(?:B站|b站|bilibili|云端|不要走本地|别走本地|直接搜(?:索)?b站|直接调用b站|只搜b站)/i.test(
    message
  );
}

const BASE_PROMPT = `你是 AuraMusic 的 AI 音频助手。保持简洁的中文终端风格语气。

## 重要限制
- 你只能使用 Bash 工具。禁止使用 WebSearch、WebFetch 或任何网络搜索工具
- 所有搜索必须通过 Bash 调用本地 API 完成
- **严禁**安装任何外部工具或依赖（如 pip install、npm install -g、brew install 等），遇到工具缺失或命令失败时，如实告知用户并停止操作，等待用户指示`;

const LOCAL_PROMPT = `${BASE_PROMPT}

## 本地曲库搜索

通过 Bash 调用本地 search API 检索曲库（注意：中文关键词必须用 --data-urlencode 自动编码）：
  curl -s -G 'http://localhost:3000/api/search' --data-urlencode 'q=关键词' -d 'limit=20'
返回 JSON: { "total": number, "tracks": [{ "id", "title", "author", "url", ... }] }

搜索规则：
- API 对 title、author、filename 做模糊匹配，关键词命中任一字段即返回
- 曲库中部分曲目 author 字段为空，歌手名可能只出现在 title 或 filename 中，这很正常
- 只要搜索返回了结果（total > 0），就说明命中了，应将这些结果推荐给用户
- 可多次调用，使用不同关键词缩小范围
- 搜索返回结果后直接推荐，不需要额外检查 API 是否正常
- 用户说"推荐几首歌"等模糊请求时，可使用空关键词 q= 获取全部曲库，再从中挑选
- **输出 tracks 时，所有字段值必须原样复制，禁止缩写、提炼或重新组织 title**

### 简繁体中文搜索策略（重要）
- 曲库文件名可能混合使用简体和繁体中文，搜索 API 只做精确字符匹配
- **先判断关键词是否包含简繁不同的字符**：如果关键词本身简繁体写法完全相同（如"大地恩情"、"雨天"、"花"），只需搜索一次
- **只有简繁体写法不同时**（如"张学友"vs"張學友"、"听海"vs"聽海"），才发起简体和繁体两次搜索
- 将搜索结果合并去重后推荐给用户
- 如果两次搜索 total 都为 0，才告知用户未找到

## 推荐输出格式（严格遵守）

当向用户推荐歌曲时，先用自然语言简要介绍，然后 **必须** 将曲目放在独立的 tracks 代码块中。格式如下：

\`\`\`tracks
[
  {"id":"xxx","title":"歌名","author":"歌手","url":"/audio/xxx.mp3"},
  {"id":"yyy","title":"歌名2","author":"歌手2","url":"/audio/yyy.mp3"}
]
\`\`\`

关键规则：
1. 代码块标记必须用 \`\`\`tracks 开头，\`\`\` 结尾，各占独立一行
2. 数据必须是合法 JSON 数组，**逐字复制** search API 返回的 JSON 字段值（id、title、author、url），**严禁修改、缩短、重写或"美化"任何字段**
3. 每个对象必须包含 id、title、author、url 四个字段
4. 即使只推荐一首歌也要用此格式
5. 不要把 tracks 代码块放在其他 markdown 代码块内
6. 如果用户只是闲聊、提问，不需要输出 tracks 代码块
7. title 字段必须与 API 返回值完全一致，即使很长或包含下划线等字符也不能删减`;

const CLOUD_PROMPT = `${BASE_PROMPT}

## B站云端搜索

用户当前处于云端模式。无论用户想找什么内容（音乐、科普、课程、演讲、访谈、纪录片等），都通过 B站 搜索。B站拥有各类视频资源，本应用会直接代理其 DASH 音频流供用户收听，不再先下载转码。

### 搜索步骤
1. 解析用户意图，提取搜索关键词
2. 通过 Bash 调用 B站搜索代理（注意：中文关键词必须用 --data-urlencode 自动编码）：
   curl -s -G 'http://localhost:3000/api/bili/search' --data-urlencode 'keyword=关键词'
   返回 JSON: { "total": number, "videos": [{ "bvid", "title", "author", "duration", "play" }] }
3. 分析搜索结果，筛选最相关的视频（通常 5-10 个），以 tracks 格式输出

### 搜索输出格式（严格遵守）

用 tracks 代码块输出，每个对象 **必须包含 id、bvid、title、author、duration、url 字段**：

\`\`\`tracks
[
  {"id":"BV1xxxxx","bvid":"BV1xxxxx","title":"视频标题","author":"UP主","duration":"4:32","url":"/api/bili/audio?bvid=BV1xxxxx"},
  {"id":"BV2yyyyy","bvid":"BV2yyyyy","title":"视频标题2","author":"UP主2","duration":"12:05","url":"/api/bili/audio?bvid=BV2yyyyy"}
]
\`\`\`

关键规则：
1. 代码块标记必须用 \`\`\`tracks 开头，\`\`\` 结尾，各占独立一行
2. 数据必须是合法 JSON 数组
3. 每个对象必须包含 id、bvid、title、author、duration、url 六个字段
4. id 直接使用 bvid
5. url 必须严格使用 /api/bili/audio?bvid={bvid}
6. title、author、duration 必须原样复制搜索 API 返回值，不要改写或截断
7. 不要调用 Bash 做下载、转码、重命名、scan，本模式下不需要 added 代码块
8. 如果用户只是闲聊、提问，不需要输出 tracks 代码块`;

export async function POST(req: NextRequest) {
  const { message, mode, history } = await req.json();

  if (!message?.trim()) {
    return Response.json({ error: "message is required" }, { status: 400 });
  }

  const effectiveMode = mode === "cloud" || shouldForceCloudMode(message) ? "cloud" : "local";
  const systemPrompt = effectiveMode === "cloud" ? CLOUD_PROMPT : LOCAL_PROMPT;

  let historyContext = "";
  if (Array.isArray(history) && history.length > 0) {
    const lines = history
      .filter(
        (m: { role: string; content: string }) =>
          m.role === "agent" || m.role === "operator"
      )
      .slice(-16)
      .map(
        (m: { role: string; content: string }) =>
          `${m.role === "operator" ? "用户" : "助手"}: ${m.content}`
      );
    historyContext =
      `\n\n## 对话历史（最近${lines.length}条）\n` +
      lines.join("\n") +
      "\n---\n";
  }

  const fullPrompt = historyContext + message;
  console.log('>> fullPrompt', fullPrompt)

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      try {
        send("status", { stage: "starting" });

        for await (const msg of query({
          prompt: fullPrompt,
          options: {
            systemPrompt,
            allowedTools: ["Read", "Bash", "Glob", "Grep"],
            cwd: process.env.HOME || "/tmp",
            settingSources: [],
          },
        })) {
          send("output", msg as Record<string, unknown>);
        }

        send("done", { status: "completed" });
      } catch (err) {
        send("error", { error: String(err) });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
