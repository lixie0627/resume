// 腾讯云 EdgeOne Pages Function: POST /api/analyze
// 文件路径 functions/api/analyze.js -> 路由 /api/analyze
// 部署前在 EdgeOne Pages 项目设置里添加环境变量 DEEPSEEK_API_KEY
const DEEPSEEK_API_URL = 'https://api.deepseek.com/chat/completions';

const RESUME_TEXT = `姓名：李勰
背景：技术+AI产品复合背景。多年开发与产品管理经验，持有PMP/NPDP/心理学认证。理解LLM/Agent/RAG原理，深度实践VibeCoding，沉淀可复用的方法论。擅长数据驱动产品迭代，从0到1落地AI估价平台、资产管理等系统，兼具代码能力与产品思维。
学历：中国地质大学 · 计算机科学与技术 · 32岁

工作经历：
1. AI产品全链路训练（2025.04 - 至今，独立学习与实践）
   - 系统学习并落地大语言模型（LLM）、RAG知识库、Agent、Skill、VibeCoding等AI核心技术体系。
   - 小红书爆款笔记仿写工具、企业级RAG智能助手、VibeCoding实践、零售门店诊断系统、B2B生鲜供应链标签工厂系统。
2. 北京我爱我家房地产经理有限公司（2018.04 - 2025.01，产品经理 & 前端工程师）
   - 主导相寓App/小程序/官网地图找房、VR看房、线上签约、会员体系等核心模块。
   - 从0到1搭建AMS资产管理系统，推动无纸化签约，经纪人人均作业效率提升40%。
   - 参与二手房智能估价平台，与算法团队制定多模态数据集标准。
3. 北京多米音乐（2015.04 - 2018.02，前端开发工程师）
   - 负责多米音乐、偶扑app及广告活动页Web前端开发。

核心优势：
- AI技术深度理解：具备扎实的机器学习与深度学习基础，理解LLM、Agent、RAG、Transformer等核心原理。
- AI工具实践专家：熟练使用Axure、Figma、XMind、Office，了解Python、Java、SQL，熟悉Dify、Coze等AI开发平台。
- 产品全链路 & 数据驱动：拥有多年前端开发经验与计算机背景，持有PMP、NPDP、心理学证书。

项目作品：
- 二手房智能估价平台（产品+AI融合）：多模态大模型+房源数据，覆盖北京1000+小区，误差率降低5.2%。
- TravelMap（独立产品/开发者）：地图打点+AI攻略，1周从概念到Demo。
- 相寓委托及客户管理系统（产品负责人）：业主全委托资产管理，线上签约与租客服务，使用率达98%。`;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

function jsonResponse(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: Object.assign({ 'Content-Type': 'application/json; charset=UTF-8' }, CORS_HEADERS)
  });
}

export async function onRequest(context) {
  const request = context.request;
  const env = context.env || {};

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed' }, 405);
  }

  // 清洗：去掉所有空白、不可见字符与引号，再提取 sk- 开头的 Key
  const rawKey = (env.DEEPSEEK_API_KEY || '').replace(/[^\x21-\x7E]/g, '').replace(/["']/g, '');
  const keyMatch = rawKey.match(/sk-[A-Za-z0-9]+/);
  const apiKey = keyMatch ? keyMatch[0] : rawKey;
  if (!apiKey) {
    return jsonResponse({ error: '未配置 DEEPSEEK_API_KEY 环境变量' }, 500);
  }

  let body = {};
  try {
    body = await request.json();
  } catch (e) {
    body = {};
  }
  const jdText = body && body.jd ? String(body.jd).trim() : '';
  if (!jdText) {
    return jsonResponse({ error: '缺少 jd 参数' }, 400);
  }

  const payload = {
    model: 'deepseek-chat',
    messages: [
      {
        role: 'system',
        content:
          '你是一位专业的HR简历匹配分析专家。请根据候选人简历和职位JD，从学历、工作经验、技能特长、软技能四个维度分析匹配度，并给出综合评分、匹配亮点和总结。必须严格按JSON格式返回，不要包含任何其他文字。'
      },
      {
        role: 'user',
        content: `候选人简历：\n${RESUME_TEXT}\n\n职位描述（JD）：\n${jdText}\n\n请按以下JSON格式返回分析结果：\n{\n  "score": 0-100的综合评分,\n  "edu": 0-100的学历匹配度,\n  "exp": 0-100的工作经验匹配度,\n  "skill": 0-100的技能匹配度,\n  "soft": 0-100的软技能匹配度,\n  "highlights": ["<p><strong>JD中的某个要求</strong></p><p>候选人如何匹配该要求的说明</p>", ...],\n  "conclusion": "一段总结性文字"\n}`
      }
    ],
    temperature: 0.7
  };

  try {
    const upstream = await fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(payload)
    });

    if (!upstream.ok) {
      const detail = await upstream.text();
      return jsonResponse({ error: `API请求失败: ${upstream.status}`, detail: detail.slice(0, 200), keyLen: apiKey.length, keyHead: apiKey.slice(0, 3) }, upstream.status);
    }

    const data = await upstream.json();
    const content =
      (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
    const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) || content.match(/```\s*([\s\S]*?)\s*```/);
    const jsonStr = jsonMatch ? jsonMatch[1].trim() : content.trim();
    const result = JSON.parse(jsonStr);

    return jsonResponse(result, 200);
  } catch (e) {
    return jsonResponse({ error: e.message || '分析失败' }, 500);
  }
}
