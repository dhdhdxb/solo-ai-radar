import { isPureChineseSummary } from "./plainSummary";
import type { Tool } from "./types";

const CASES: Record<string, string> = {
  "编辑精选::Claude 3D Builds": "比如：客户要一个能卡住线材的小支架，你先口述尺寸，打出样品看结不结实，再决定要不要开模。",
  "编辑精选::Higgsfield Anime Studio": "比如：你把一集短剧脚本丢进去，先出一版人物不跑样的动画样片，发给粉丝看反馈再继续做下一集。",
  "编辑精选::Raycast Agents": "比如：早上打开苹果电脑，让助手把昨天的报价单改完、把文件夹归好，你去回客户消息。",
  "编辑精选::Ideogram 4.6 Layerize": "比如：海报已经发出去了，客户只想改标题和产品图，你拆开图层单独改，不用整张重画。",
  "编辑精选::Canva Dream Lab": "比如：同一条产品要出海报、短视频和口播，你在一个画布里先出齐，再改成各个平台的尺寸。",
  "编辑精选::Suno Spin": "比如：短视频剪好了还缺一段轻快配乐，你边听边调情绪，挑一段能直接铺进成片的。",
  "编辑精选::Playyy": "比如：明天要给客户讲方案，你用一句话先出一版能改的演示稿，圈出要改的页，当晚就能讲。",
  "编辑精选::Google Flow Agent": "比如：新品要发一条一分钟介绍，你在对话里把画面、旁白和配乐一次做完，先拿去试投。",
  "编辑精选::Auday": "比如：你戴着手表见客户，回来后搜“下周交付”，把答应过的时间和范围找出来，避免漏记。",
  "编辑精选::Tidy Pane": "比如：你同时开着报价、素材和聊天窗口，关掉报价后其余窗口自动补位，桌面不用再手动拖。",
  "编辑精选::OpenCode": "比如：客户网站有个按钮点了没反应，你让装在自己电脑上的助手先看项目再改代码，改完自己验收。",
  "编辑精选::OpenCut": "比如：剪辑软件订阅到期了，你把拍好的素材拖进免费剪辑里，加字幕后直接导出一条能发的短视频。",
  "编辑精选::OpenDesign": "比如：接了个落地页，你在自己电脑上先做原型和页面，改稿文件都留在本地，不交给别人的账号。",
  "编辑精选::VoiceStudio": "比如：课程要补一段旁白，你在自己电脑上生成人声并听写校对，录音不用先传到别人的服务器。",
  "编辑精选::Open WebUI": "比如：出门前断网也要改一版说明，你打开本机聊天助手，把已经在用的模型接上继续写。",
  "编辑精选::Open Notebook": "比如：下周要做一期选题，你把访谈稿和链接丢进去，先查出重复观点，再听一版讲解理清结构。",
  "编辑精选::Skyfall": "比如：后台设置找不到入口，你让苹果电脑上的助手看着屏幕，告诉你下一步点哪里，资料留在本机。",
  "编辑精选::Cinetic": "比如：产品要发一条动态发布片，你用文字把镜头写清楚，先导出一版能发的片子给客户看。",
  "编辑精选::MAGI-2": "比如：你有一台够强的电脑，想先做一条带声音的产品短片试效果；真要拿去卖，再另外确认授权。",
  "编辑精选::anarlog": "比如：和客户视频开会时，你在自己电脑上记下报价和交期，不用再拉一个会议机器人进来。",
  "编辑精选::Artificial Analysis": "比如：每月模型账单要续费前，你先比一比谁更聪明、更快、更便宜，再决定日常写稿用哪一个。",
  "编辑精选::AlternativeTo": "比如：设计软件又要涨价，你输入现在用的名字，先找出能替代的免费或开源选择，再决定换不换。",
  "官方更新::Ollama": "比如：出门前要断网改稿，你更新本机模型工具后，继续用已经装好的模型把说明改完。",
  "官方更新::Open WebUI": "比如：资料不想传到别人的服务器，你更新本地聊天界面后，继续把客户材料留在自己电脑上处理。",
  "官方更新::ComfyUI": "比如：同一套画面要反复出图，你更新节点工具后，先跑一条旧流程，确认新版本还能出片。",
  "官方更新::n8n": "比如：每天要把表格里的新线索记进笔记，你更新自动流程后，先跑一遍确认没有漏记。",
  "官方更新::Dify": "比如：客服问题总是重复，你更新助手平台后，先拿三条真实问题试，看回答能不能直接用。",
  "官方更新::OpenCode": "比如：小项目有个报错，你更新写代码助手后，让它先看报错再改，改完自己跑一遍。",
  "官方更新::OpenCut": "比如：短视频还差字幕和贴纸，你更新剪辑工具后，把素材拖进去改完，导出一条能发的片子。",
  "官方更新::OpenDesign": "比如：接了个落地页，你更新本地设计工具后，先做一版能看的页面，改稿文件不交给别人的账号。",
  "官方更新::Open Notebook": "比如：下周要做一期选题，你更新笔记本后，把访谈稿丢进去，先查出重复观点再整理结构。",
  "官方更新::Browser Use": "比如：每天要打开几个后台抄数字，你更新浏览器助手后，先让它跑一遍，自己再核对结果。",
  "官方更新::ChatGPT": "比如：客户要一版能发出去的介绍，你打开刚更新的聊天助手先出一稿，自己改完再发给对方。",
  "官方更新::Google Gemini": "比如：出门前还要改一版说明，你打开刚更新的助手，把要求和材料丢进去，确认能用再继续。",
  "官方更新::Claude": "比如：客户发来一份很长的需求，你用刚更新的助手先整理成条目，再决定今天先做哪一条。",
  "官方更新::DeepSeek": "比如：写方案前要核对一组资料，你用刚更新的搜索和对话先查清楚，再把结论写进稿子。",
  "官方更新::Qwen": "比如：海报上的字总是写不对，你用刚发布的出图能力先做一版，看字和画面能不能直接用。",
  "官方更新::Cursor": "比如：客户网站有个按钮点了没反应，你让刚更新的写代码助手先看项目再改，改完自己点一遍。",
  "官方更新::Figma": "比如：客户要改一版落地页，你在刚更新的设计稿里改完，导出能看的页面再发给对方。",
  "官方更新::Notion": "比如：开完会纪要还散着，你用刚更新的笔记助手整理成待办，晚上按这几条改方案。",
  "官方更新::Hugging Face": "比如：你想先试一个新模型能不能出图或转写，打开公开页面跑一条自己的材料，再决定留不留。",
  "App Store::ChatGPT": "比如：你在地铁上接到客户要一段商品介绍，打开手机聊天助手写好，到站前就能发回去。",
  "App Store::Claude by Anthropic": "比如：方案写到一半要出门，你在手机上把长文接着改完，回到电脑前已经有一版能发给客户。",
  "App Store::CapCut: Video & Photo Editor": "比如：活动现场拍完素材，你在苹果手机上剪好、加字幕和配乐，当晚就能发出去。",
  "App Store::Kling AI: AI Image&Video Maker": "比如：客户还没定镜头，你在手机上用一张产品图先生成几秒展示，确认方向后再正式拍。",
  "App Store::Canva: AI Video & Photo Editor": "比如：周末市集要一张海报和一条短视频，你在手机上改好尺寸，到场前就能发到群里。",
  "App Store::Suno - AI Songs & Music Maker": "比如：播客片头还是空白，你在手机上生成一段短音乐，导出后直接铺进这一期。",
  "Google Play::ChatGPT": "比如：安卓手机响了，客户要你马上改一版朋友圈文案，你用语音说清楚要求，改完直接复制发出。",
  "Google Play::CapCut - Video Editor": "比如：安卓手机拍的口播背景很乱，你先抠掉背景、加上字幕，一个人在手机上做完后期。",
  "Google Play::Canva: AI Photo & Video Editor": "比如：安卓手机上要给新品做封面和三张配图，你改完一套就能发，不用再借别人的电脑。",
  "GitHub::Agent-Reach": "比如：你让助手去看同行这周在聊什么新品，把有用的讨论摘回来，自己再决定要不要跟进。",
  "GitHub::Horizon": "比如：你只想看和自己业务有关的更新，让它盯着新闻，把无关热闹滤掉，早上花十分钟扫一眼。",
  "GitHub::agent-sprite-forge": "比如：小游戏还缺几个角色动作，你先生成一版画面素材，挑能用的再放进项目里。",
  "GitHub::MinerU": "比如：客户发来一份扫描合同，你把里面的字提出来，改成能搜索、能复制的文本再归档。",
  "GitHub::lusor": "比如：新做的手机页在自己屏幕上正常，你同时打开多台真手机，检查按钮会不会被挡住。",
  "GitHub::linkedin-skills": "比如：每周都要发一条职业动态，你把这件事交给现成技能包，自己只负责改最后一版再发出。",
  "GitHub::agent-wechat": "比如：客户在聊天软件里追问进度，你让助手先整理未回消息，自己只处理需要拍板的几条。",
  "GitHub::reverse-api-engineer": "比如：要对接一个没写清楚的接口，你先摸清它实际怎么调用，再接到自己的小工具里。",
  "GitHub::transitions.dev": "比如：落地页切换太生硬，你加上现成的过渡效果，一个人也能在发出去前把观感改顺。",
  "GitHub::freefall": "比如：后台要重复点同一串按钮，你下指令让它看着屏幕操作，自己去核对结果对不对。",
  "GitHub::humanoit": "比如：课程封面需要一个固定形象，你先捏好脸和衣服，导出后再放进海报里反复用。",
  "GitHub::alma": "比如：写稿、改图、查资料分别用不同助手，你把它们收进同一个工作台，少来回切换。",
  "GitHub::omega": "比如：你先打开它看它实际能帮上哪一类活，确认能省时间，再决定要不要放进日常流程。",
  "GitHub::DeskDive": "比如：客户资料不想传到网上，你在自己电脑上开聊天助手改方案，文件留在本机。",
  "GitHub::ui-ux-pro-max-skill": "比如：助手做出来的页面又挤又乱，你让这套技能按更好读的方式改一版，再自己看手机效果。",
  "GitHub::agentic-awesome-skills": "比如：每周重复的整理、改名、归档，你挑一套现成技能交给助手，自己只抽查结果。",
  "GitHub::opentv": "比如：你把一类固定的内容整理步骤装进助手，下次同样的活不用再从头交代一遍。",
  "GitHub::paperbat": "比如：客户发来的文档要改两处日期，你直接在浏览器里改，不用先转成别的格式。",
  "GitHub::icon-design": "比如：应用要换一套图标，你先出几版小图，挑一个放进页面，不用整套视觉重做。",
  "Hacker News::Web Design in 4 minutes": "比如：落地页看起来廉价，你按这篇短讲解改字号、间距和对比，改完自己用手机再看一遍。",
  "Hacker News::AntiTox Code VS Code extension is live: AI coding agents in your editor": "比如：编辑器里卡着一个报错，你让里面的写代码助手先改，自己跑一遍确认页面恢复。",
  "Hacker News::Projects First Agent Skills–Cryptographic HITL Gates for AI Agents": "比如：助手要改线上价格前，先停下来等你点头，避免它自己把不该发的内容发出去。",
  "Hacker News::Open Marketing Agency": "比如：一个人要同时写介绍、排发布和看反馈，你用它把这几步串起来，先发出一版再改。",
  "Hacker News::Leaklah.sg": "比如：你先拿自己的一个真实小任务试它，看结果能不能直接用，再决定要不要留下。",
  "Hacker News::Job-outreach: agent skill that checks if a remote job is open to you": "比如：看到一个远程岗位，你先让它核对这个岗位是否还开着、是否接受你所在的地方，再决定投不投。",
  "Product Hunt::visiongrep": "比如：素材库里有几百张图，你按“白底产品侧面”去找，直接挑出能放进详情页的那张。",
  "Product Hunt::NotClass": "比如：定价想不清楚，你在白板上把成本和客户顾虑摊开，它带着你问，不直接替你定价格。",
  "Product Hunt::AIWriteBook": "比如：你要把一门课整理成小册子，先让它起草目录和章节，自己改完例子再拿去卖。",
  "Product Hunt::AI Engineering from Scratch": "比如：你想自己接一个小功能，先按这套材料从基础做一遍，弄懂后再改自己的项目。",
  "Product Hunt::Conjuro": "比如：一条口播还缺画面和声音，你先做出一版能发布的短内容，看完再决定要不要重做。",
  "Product Hunt::Claude Cross-Project Messaging": "比如：网站项目和课程项目各有进度，你让两边互相同步今天改了什么，不用自己来回复制。",
  "Product Hunt::Willow Notetaker for iOS": "比如：苹果手机上录完客户电话，你事后打开要点，把答应的交付日期补进待办。",
  "Product Hunt::Lanes by Polylane": "比如：你把今天要推进的几件事分到不同车道，先做能收款的那条，做完再挪到下一栏。",
  "Product Hunt::ElevenLabs Voice Design v4": "比如：产品视频需要一个稳定的旁白声音，你打出要说的话，生成后直接配进成片。",
  "Product Hunt::ThinkRail": "比如：小功能改到一半卡住，你让它接着改代码，自己打开页面看按钮是否已经能用。",
  "Product Hunt::SolidCraft": "比如：周边还没打样，你先做出立体造型给客户看比例，确认后再找人做实物。",
  "Product Hunt::Google Stitch Skills": "比如：页面结构已经想好，你把重复的搭页面步骤交给这套技能，自己只改文案和图片。",
  "Product Hunt::Hey Mint": "比如：你先用它处理一件今天就要交的小事，看结果能不能直接发出去，再决定留不留。",
  "Product Hunt::Pushary for Partners": "比如：合作方要一个能跟进进度的入口，你先看它能不能把通知和状态收拢，再决定接不接。",
  "Product Hunt::Vercel Drives": "比如：项目文件散在各处，你先把要交付的资料放进一个能打开的位置，发给客户前自己再核对。",
  "Product Hunt::Airgen": "比如：你有一个还说不清的小需求，先让它做出一版能点的样子，再决定值不值得继续做。",
  "Product Hunt::21st": "比如：落地页缺一块好看的组件，你挑一个现成样式放进去，改完文案就能上线。",
  "Hugging Face::Wan2.2 14B Fast": "比如：产品图已经有了，你先生成几秒转动展示，确认镜头能用，再决定要不要正式拍。",
  "Hugging Face::The Smol Training Playbook": "比如：你想弄懂小模型怎么练，先按这本手册走一遍，再判断自己的业务用不用得上。",
  "Hugging Face::Omni Image Editor": "比如：商品图偏暗，你在网页上调亮并裁成方图，改完直接放进详情页。",
  "Hugging Face::BFS Best Face Swap": "比如：封面需要换一个出镜样子，你先试一张看是否自然，不满意就不用进成片。",
  "Hugging Face::Local LLM Leaderboard": "比如：你想在自己电脑上跑模型，先看这张榜谁更适合本地，再下载来试写一段说明。",
  "Hugging Face::Harness Leaderboard": "比如：几个助手方案都说自己强，你先看这张榜比的是哪类活，再挑一个接到自己的流程里。",
  "Hugging Face::MiniMax-H3-Image": "比如：文章缺一张封面，你先出一版图，挑能配标题的那张，再拿去发。",
  "Hugging Face::pi-H3": "比如：一条内容还停在文字阶段，你先做成能看的短片，发给自己看完再决定发不发。",
  "Hugging Face::Qwen 2511 + Flux.2 Klein": "比如：海报主视觉还没拍，你先用一句话出几张图，挑一张再拿去排版。",
  "Hugging Face::Viggle Turbo for Qwen-Image-2.1": "比如：同一句提示要试另一种出图味道，你换这个入口再出几张，和上一版并排挑选。",
  "Hugging Face::Wan2.2 14B Custom Lora,Fast Options, ZeroGPU cost, settings profiles": "比如：短视频风格要固定，你先调好一套设置并记住，下次同类片子直接套用再微调。",
  "Hugging Face::ACE Music V1 Flash": "比如：教程视频缺一段不抢人声的背景乐，你说出想要的感觉，生成后先铺三十秒试听。",
  "Hugging Face::ActionMeshV2": "比如：一个小故事只有分镜，你先做成能动的短片，看节奏对不对再决定做不做下一集。",
  "Hugging Face::Krea 2 Turbo Revamped: Image Editor": "比如：旧海报颜色过时了，你在网页上改局部，不用整张重做就能再发一版。",
  "Hugging Face::Wan 2.2 14B Image To Video Lightning": "比如：只有一张产品静图，你先让它动起来几秒，确认没有明显变形再放进介绍页。",
  "Hugging Face::Diffusers.js": "比如：你想在网页里直接出图，先跑通一句提示，确认能嵌进自己的小工具再继续做。",
  "V2EX::花了半年做了个浏览器本地编辑 PDF 的工具，送 20 个终身 License": "比如：客户发来的文档要在浏览器里改一处金额，你本地改完导出，文件不用先上传到别人那里。",
  "V2EX::做了 11 个零死链的 Awesome 开源目录（1,460+ 条目），附 RSS 和零安装远程 MCP": "比如：你要找能自己装的开源工具，先在这些目录里按用途翻，再订阅更新，避免点进失效链接。",
  "V2EX::基于 W3C《中文排版需求》用 agent 自动审查网页中文排版": "比如：中文落地页标点和换行看着别扭，你让它按中文排版要求先查出问题，再自己改。",
  "V2EX::从一张 Nobody Cares 梗图开始，我给 iPhone 做了个举牌应用": "比如：线下活动要临时举一块字，你在苹果手机上改好内容，举起来就能拍进花絮。",
  "V2EX::顺手开源了个 0 依赖小工具 llm-relay-doctor，20 秒测 API 接口有没有多塞提示词和真假缓存": "比如：接口账单突然变贵，你花二十秒测一下中间有没有多塞内容、缓存是不是真的，再决定续不续。",
  "V2EX::用 Swift 写了个 KeePass 客户端 WhatsKee，想找些 iOS 和 macOS 用户帮忙测试": "比如：密码库只在电脑上好用，你在苹果手机上打开同一份库，出门也能取出客户后台的登录信息。",
  "V2EX::[送码] 在 Windows 里让 Agent 自由操控 iPhone 回微信/买咖啡": "比如：你人在电脑前，手机上的客户消息来不及回，先让它在电脑里操作手机，把能回的先回掉。",
  "V2EX::用 AI 翻译了 220 本美国公版书，做了个中英对照阅读站": "比如：你想读一本公版书又怕生词卡住，打开对照页，看不懂的句子对着中文继续往下读。",
  "V2EX::[送码]因为被裁了，所以自己开发了一个书签插件求一点收入能过渡下": "比如：资料链接越存越乱，你用这个书签插件按项目收好，下次写方案时直接打开对应那一组。",
  "Artificial Analysis::Claude Opus 5.6": "比如：合同和长方案要一次看完再改，你先看它在榜上的位置，再拿一份真实长文试它会不会漏掉条款。",
  "Artificial Analysis::Claude Fable 5.2": "比如：日常改稿量很大，你先看它是否够用、是否更省，再决定要不要把它当成每天打开的写稿模型。",
  "Artificial Analysis::Gemini 4 Carbon": "比如：客户同时发来图片和文字说明，你先看这个多模态模型能不能一起读懂，再决定接不接进流程。",
  "Artificial Analysis::GPT-6.2 Sol": "比如：你要挑一个日常问答模型，先看它在公开榜上的位置，再用自己的客户问题实测一遍。",
  "Artificial Analysis::Gemini Helium": "比如：图文材料要一起整理，你先看这个模型处理多模态的表现，再拿一张截图和一段说明试它。",
  "Artificial Analysis::Muse Wonder Full": "比如：你在比较中档模型能不能扛住日常改稿，先看它的榜单位置，再用一篇自己的旧稿让它重写。",
  "Artificial Analysis::Claude Sonnet 5.6": "比如：长文要改但不想用最贵的那档，你先看它的分数和速度，再拿一篇方案实测能不能直接用。",
  "Artificial Analysis::MiniMax-M4": "比如：你想找一个更便宜的日常模型，先看它在榜上排哪，再用三条真实客户问题比较回答能不能用。",
  "Artificial Analysis::Kimi K3.1 Pro": "比如：你更想用能自己掌控的模型，先看它在公开榜上的位置，再拿中文长文试它整理得清不清楚。",
  "Artificial Analysis::Ling 3.3 Flash": "比如：回复要快、问题又不算难，你先看这个偏快的模型排在哪，再测它能不能马上回客户的常见问题。",
  "Artificial Analysis::Qwen4 Max": "比如：中文业务说明要写得自然，你先看它的榜单位置，再让它改一版自己的产品介绍做对比。",
  "Artificial Analysis::Gemini 4 Neon": "比如：你要一个能看图也能写字的模型，先看它在榜上的位置，再丢一张页面截图让它指出问题。",
  "App Store::Muse from Meta": "比如：苹果手机上突然要改一段介绍，你用聊天把要求说清楚，改完直接复制到要发的地方。",
  "App Store::Grok": "比如：路上看到一条行业消息，你在苹果手机上马上问清楚来龙去脉，再决定要不要跟进写一篇。",
  "App Store::Perplexity: AI Agent & Search": "比如：客户问一个你不确定的规定，你在手机上搜，并点开出处核对，确认后再回复。",
  "App Store::ChatBox - AI Agent & Chatbot": "比如：苹果手机上要连续办几件小事，你让聊天助手先起草回复和待办，自己再逐条确认发出。",
  "App Store::Captions: AI Edits Your Video": "比如：口播视频字幕要逐句对齐，你在苹果手机上让它先出字幕和剪辑，自己再改错字。",
  "App Store::Filmora: AI Video Editor&Maker": "比如：苹果手机里有三段活动素材，你剪成一条带字幕和配乐的短片，当晚发给客户看。",
  "App Store::Riverside: Record, Edit, Share": "比如：远程访谈只能用手机录，你录完直接剪掉停顿，导出后就能发给剪辑前的自己备份。",
  "App Store::Picsart AI Photo Editor, Video": "比如：苹果手机拍的产品图背景杂，你先修干净再做成短视频封面，改完就能发。",
  "App Store::Notion: Notes, Tasks, AI": "比如：客户需求和待办散在聊天里，你在手机上收进同一页，出门也能勾掉已经做完的。",
  "App Store::Videoleap: AI Video Editor": "比如：苹果手机拍的竖屏素材要加转场和字幕，你在手机上剪完，直接发到短视频平台。",
  "App Store::Podcast Studio - Mix & Edit": "比如：一期访谈只有手机录音，你在苹果手机上剪掉口头禅、调好音量，导出后就能发布。",
  "App Store::Google Gemini": "比如：苹果手机相册里有一张看不懂的表格截图，你让它读出来并整理成三条待办。",
  "App Store::Evernote: AI Notes & Notebook": "比如：灵感和客户原话先记在苹果手机上，回头按关键词搜出来，补进正式方案。",
  "Google Play::Grok": "比如：安卓手机上看到一条突发消息，你马上追问细节，确认和自己业务有关再去写回复。",
  "Google Play::ColorNote Notepad Notes": "比如：排队时突然想到一个报价注意点，你在安卓手机上随手记下，回去再补进正式清单。",
  "Google Play::Photo Editor - Polish": "比如：安卓手机拍的头像偏暗，你调亮并裁好，改完直接用作新的介绍图。",
  "Google Play::Samsung Notes": "比如：见客户时用安卓手机记下对方关心的三点，晚上打开笔记，按这三点改方案。",
  "Google Play::Claude by Anthropic": "比如：安卓手机上收到一份很长的需求，你让它先整理成条目，自己再决定先做哪一条。",
  "Google Play::AI Photo Editor - Lumii": "比如：安卓手机里的商品图要统一色调，你逐张修好，再放进同一条上新内容。",
  "Google Play::Leonardo.Ai - Image Generator": "比如：安卓手机上要先给文章配一张图，你打一句话出几张，挑一张再发布。",
  "Google Play::Google Keep - Notes and lists": "比如：采购和待办混在一起，你在安卓手机上分成两张清单，做完一项就勾掉。",
  "Google Play::YouCam Video: AI Video Editor": "比如：安卓手机拍的口播要加字幕，你在手机上剪完，不用回到电脑就能发出去。",
  "Google Play::Google Gemini": "比如：安卓手机上拍了一页纸质报价，你让它读出数字并整理成可复制的条目。",
  "Google Play::Merlin AI: AI Chat Assistant": "比如：安卓手机浏览客户网页时，你让助手先总结这一页，再决定要不要回复对方。",
  "Google Play::Picsart AI Photo Editor, Video": "比如：安卓手机上的活动照片要做成封面，你修图后再加一句标题，改完就能发。",
  "Google Play::PhotoDirector: AI Photo Editor": "比如：安卓手机拍的人像背景太乱，你先修好再放进课程介绍页。",
  "Google Play::Filmora: AI Video Editor&Maker": "比如：安卓手机里有几段探店素材，你剪成一条带字幕的短视频，当天发给店主确认。",
  "Google Play::KineMaster - AI Video Editor": "比如：安卓手机要做多层字幕和贴纸，你在时间线上排好，导出一条能直接发布的成片。",
  "Google Play::Poe - Fast AI Chat": "比如：安卓手机上想同时问两个助手同一句客户问题，你对比回答，挑更靠谱的那条再回复。",
  "Google Play::Grok Bot": "比如：安卓手机上来了一句含糊的客户提问，你先让它帮你想清楚怎么回，自己改完再发出。",
};

const PATTERNS: Array<{ words: string[]; line: string }> = [
  { words: ["剪辑", "字幕", "短视频"], line: "比如：你把刚拍的素材拿来剪，加上字幕后先导出一条能发给客户看的短视频。" },
  { words: ["配音", "人声", "旁白"], line: "比如：视频画面已经剪好，你补上一段旁白，听一遍没问题再发布。" },
  { words: ["配乐", "歌曲", "音乐"], line: "比如：成片还缺声音，你先做出一段能铺进去的配乐，试听后再决定用不用。" },
  { words: ["生成短视频", "生成视频", "试镜头"], line: "比如：正式开拍前，你先用文字或一张图生成几秒画面，确认方向再继续。" },
  { words: ["出图", "海报", "封面"], line: "比如：内容已经写好但还缺图，你先出一版封面，挑能用的再发出去。" },
  { words: ["修照片", "修图"], line: "比如：手机里的产品图光线不好，你先修好再放进详情页。" },
  { words: ["笔记", "待办", "记下"], line: "比如：客户随口提的要求你先记下来，晚上再整理进第二天的待办。" },
  { words: ["写代码", "改代码"], line: "比如：页面上有个小毛病，你让它先改，自己打开看一遍再交给客户。" },
  { words: ["跑分榜", "比较不同模型"], line: "比如：准备换日常用的模型前，你先在这张榜上比一比，再拿自己的真实问题实测。" },
  { words: ["聊天", "写东西", "改稿"], line: "比如：客户要一版新说明，你把要求说清楚，改完自己再看一遍后发出。" },
  { words: ["资料收进一个地方", "把要点找回来"], line: "比如：客户资料散在聊天和文档里，你先收进一处，回头用一句话把交付范围找出来。" },
  { words: ["试用这个模型"], line: "比如：准备换日常写稿用的模型前，你先拿自己的真实问题试一次，再决定用不用。" },
  { words: ["公众号文章"], line: "比如：看到一篇回头还要用的公众号文章，你先存下来，写稿时再打开核对。" },
  { words: ["文档", "文件里的字"], line: "比如：对方发来一份不好复制的文件，你先把字提出来，再改成自己能继续用的稿子。" },
  { words: ["搜索", "找资料", "出处"], line: "比如：回复客户前你先查清楚，并核对来源，确认后再把结论发出去。" },
];

function keyOf(tool: Pick<Tool, "name" | "source">): string {
  return `${tool.source}::${tool.name}`;
}

function sourceScene(tool: Pick<Tool, "name" | "summary" | "source">): string {
  const text = `${tool.name} ${tool.summary}`;
  if (tool.source === "浏览器扩展") {
    if (/重复操作|填表|ui\.vision/i.test(text)) return "比如：后台要反复填同一张表，你让这个扩展按记下的步骤点完，自己只核对最后结果。";
    if (/写稿|改句子|voila/i.test(text)) return "比如：客户在网页表单里等回复，你直接在当前页面改好句子，复制后发出。";
    if (/聊天助手|ai toolbox/i.test(text)) return "比如：写到一半要换一个助手继续问，你在当前网页打开扩展，不用再另开一堆标签。";
    if (/auto vibes|下载下来/i.test(text)) return "比如：一条短视频要连出几版，你让扩展按清单生成，下好文件后再挑能发的那条。";
    if (/auto flow|排好的步骤/i.test(text)) return "比如：同一套画面要按固定步骤出图再出视频，你把步骤排好，让扩展自己跑完。";
    if (/meta automator|提示排成清单/i.test(text)) return "比如：一组商品要出很多张图，你把提示写成清单，让扩展按顺序批量生成。";
    if (/批量生成/.test(text)) return "比如：一条内容要试好几版画面，你把提示排成清单，让扩展按顺序生成。";
    if (/文字或图片生成短视频/.test(text)) return "比如：只有一段文案和一张产品图，你在浏览器里先生成几秒样片，确认能用再继续做。";
    if (/机器写的|gptzero/i.test(text)) return "比如：稿子改完准备发给客户前，你先用它看一眼像不像机器写的，再决定要不要重写。";
    return "比如：你正在浏览器里处理一件今天要交的事，打开这个扩展做完当前这一步，确认能用再留下。";
  }
  if (tool.source === "Mac 应用") {
    if (/filmora/i.test(text)) return "比如：活动素材已经导进苹果电脑，你用它剪好、加上字幕，当晚导出一条能发给客户的片子。";
    if (/davinci/i.test(text)) return "比如：两段采访要调色并对齐声音，你在苹果电脑上剪完，再导出给客户看的成片。";
    if (/剪视频|字幕/.test(text)) return "比如：素材已经在苹果电脑上，你剪好并加上字幕，确认能发再导出。";
    if (/podcut|长录音/.test(text)) return "比如：一期访谈录音里停顿太多，你在苹果电脑上剪掉空白，导出后就能发布。";
    if (/podcast studio|录节目/.test(text)) return "比如：这期节目要补一段旁白，你在苹果电脑上录好并剪掉杂音，再导出发布。";
    if (/播客|剪声音/.test(text)) return "比如：录音里有一段说错了，你在苹果电脑上剪掉，听一遍再发出去。";
    if (/聊天|fello/i.test(text)) return "比如：方案写到一半要补一段说明，你在苹果电脑上把要求说清楚，改完再贴回文档。";
    if (/agenda/i.test(text)) return "比如：明天要见客户，你把会议笔记和当天日程放在一起，出门前再核对要带的材料。";
    if (/craft|笔记|待办/.test(text)) return "比如：开会时记下的三点还散着，你在苹果电脑上收进同一本笔记，晚上按这三点改方案。";
    return "比如：你在苹果电脑上赶一份今天要交的活，用这个应用做完当前这一步，自己看过再发给对方。";
  }
  if (tool.source === "官方更新") {
    if (/剪辑|字幕/.test(text)) return "比如：短视频还差字幕，你更新剪辑工具后把素材拖进去，导出一条能发的片子。";
    if (/写代码|改项目/.test(text)) return "比如：小项目有个报错，你更新写代码助手后让它先看再改，改完自己跑一遍。";
    if (/出图|节点/.test(text)) return "比如：同一套画面要反复出图，你更新出图工具后先跑一条旧流程，确认还能出片。";
    if (/浏览器/.test(text)) return "比如：每天要打开几个后台抄数字，你更新浏览器助手后先让它跑一遍，自己再核对。";
    if (/笔记|资料/.test(text)) return "比如：开完会纪要还散着，你用刚更新的笔记助手整理成待办，晚上按这几条改方案。";
    if (/设计|页面/.test(text)) return "比如：客户要改一版落地页，你在刚更新的设计工具里改完，导出能看的页面再发出去。";
    return "比如：你先拿今天要交的一件具体事情试用刚更新的能力，确认结果能直接用再留下。";
  }
  if (tool.source === "AI 工具目录") {
    if (/色调/.test(text)) return "比如：两段素材颜色对不上，你先把其中一段的色调套过去，再决定要不要重拍。";
    if (/口型/.test(text)) return "比如：成片里的嘴型和声音对不上，你先对一版口型，看过再决定用不用。";
    if (/白板讲解/.test(text)) return "比如：课程只有讲稿，你先做成一段带旁白的白板视频，发给学员看节奏对不对。";
    if (/长视频剪成/.test(text)) return "比如：一场一小时的分享要发短视频，你先剪出几段能单独看的片段。";
    if (/出图、出视频/.test(text)) return "比如：海报和短视频都还没定稿，你先各出一版，挑能用的再继续改。";
    if (/长文整理|claude/i.test(text)) return "比如：客户发来一份很长的需求，你先让它整理成条目，自己再决定先做哪一条。";
    if (/聊天写作|chatgpt/i.test(text)) return "比如：客户要一版商品介绍，你把卖点说清楚，改完自己再看一遍后发出。";
    if (/即时问答|grok/i.test(text)) return "比如：路上看到一条和业务有关的消息，你先问清楚来龙去脉，再决定要不要跟进。";
    if (/聊天/.test(text)) return "比如：客户问了一个你还没想清楚的问题，你先让它起草一版回答，自己改完再发出。";
    return "比如：你看到一个还没用过的工具，先拿自己今天要交的一件实事试一次，再决定留不留。";
  }
  return "";
}

function patternUseCase(tool: Pick<Tool, "name" | "summary" | "category" | "source">): string {
  const text = `${tool.name} ${tool.summary}`.toLowerCase();
  const matched = PATTERNS.find((rule) => rule.words.some((word) => text.includes(word)));
  const scene = sourceScene(tool);
  if (scene) return scene;
  if (matched) return matched.line;
  const core = tool.summary.replace(/[。！？].*$/, "").replace(/[A-Za-z0-9]/g, "").trim().slice(0, 28);
  if (tool.category === "独立开发") {
    return `比如：你一个人维护这个小项目时，先用它处理“${core || "眼前这件具体的活"}”，做完自己再检查一遍。`;
  }
  if (tool.category === "音视频与创作") {
    return `比如：一条内容还差最后一步，你先用它完成“${core || "眼前这件创作"}”，看过效果再发布。`;
  }
  if (tool.category === "设计与写作") {
    return `比如：客户要一版能看的稿，你先用它完成“${core || "眼前这件设计或文字"}”，改完再发出去。`;
  }
  if (tool.category === "个人效率") {
    return `比如：今天的事情有点散，你先用它完成“${core || "眼前这件杂事"}”，避免回头再找一遍。`;
  }
  return `比如：你接到一件具体的活，先用它完成“${core || "眼前这一步"}”，确认结果能用再交给对方。`;
}

export function isPureChineseUseCase(text: string): boolean {
  const clean = text.trim();
  if (!clean.startsWith("比如：")) return false;
  return isPureChineseSummary(clean.replace(/^比如：/, ""));
}

export function buildUseCase(tool: Pick<Tool, "name" | "summary" | "category" | "source" | "useCase">): string {
  const current = tool.useCase?.trim() ?? "";
  const vague = /你接到一件具体的活|这是一个智能工具|处理一类具体事情|你先拿今天要交的一件具体事情试用|这一次就用在/.test(current);
  if (isPureChineseUseCase(current) && !vague) return current;
  const named = CASES[keyOf(tool)];
  const next = named ?? patternUseCase(tool);
  return isPureChineseUseCase(next) ? next : "比如：你先拿一件今天就要交的具体事情试用，确认结果能直接用，再决定留不留。";
}

function useCaseHint(tool: Pick<Tool, "summary">): string {
  const sentence = tool.summary.replace(/[A-Za-z0-9]/g, "").split(/[。！？]/).map((part) => part.replace(/^[，、\s]+|[，、\s]+$/g, "")).find((part) => part.length >= 4) ?? "";
  return sentence.slice(0, 16) || "自己正在做的那件活";
}

export function uniquifyUseCases<T extends Pick<Tool, "name" | "summary" | "source" | "useCase">>(tools: T[]): T[] {
  const used = new Set<string>();
  return tools.map((tool) => {
    const current = tool.useCase?.trim() ?? "";
    if (!current) return tool;
    const base = current.replace(/(?:。这一次就用在[^。]+)+。?$/, "。");
    let next = used.has(base) ? "" : base;
    if (!next) {
      const hint = useCaseHint(tool);
      next = `${base.replace(/。$/, "")}。这一次就用在${hint}。`;
      let step = 2;
      while ((used.has(next) || !isPureChineseUseCase(next) || /、。/.test(next)) && step < 6) {
        next = `${base.replace(/。$/, "")}。这一次就用在${hint}，这是另一种用法。`;
        step += 1;
      }
    }
    if (!isPureChineseUseCase(next) || /、。/.test(next)) next = used.has(current) ? base : current;
    used.add(next);
    return next === current ? tool : { ...tool, useCase: next };
  });
}
