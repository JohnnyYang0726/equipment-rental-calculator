import React, { lazy, Suspense, useRef, useState, useCallback, useEffect } from "react";
const TeamWorkspace = lazy(() => import("./TeamWorkspace"));
import { customerDocumentHtml, CUSTOMER_DOCUMENT_CSS } from "./customer-document";
import {
  Calculator,
  Plus,
  Phone,
  ClipboardList,
  Copy,
  Save,
  Download,
  BookOpen,
  Printer,
  RotateCcw,
  Truck,
} from "lucide-react";
import {
  PLANS,
  KIND_NAMES,
  newQuote,
  makeLine,
  pricingMode,
  changePricingMode,
  customerLineScope,
  calculateQuote,
  quoteText,
  restoreQuote,
  money,
  type Quote,
  type Inquiry,
  type Line,
  type Kind,
} from "./quote-core";
import { appendTemplate, RENTAL_TEMPLATES, dateHints, copyCustomerQuote, closeCustomerDialogs } from './quote-workflow.js';
import { flushSync } from 'react-dom';
import { quoteFingerprint } from './team-format';
const STORAGE = "yj_rental_inquiry_v1";
const MANUAL: Record<Kind, string[]> = {
  equipment: [
    "獨立螢幕",
    "路由器／交換器",
    "Wi-Fi基地台 AP",
    "其他設備／特殊租期",
  ],
  software: [
    "Office 授權（另確認適用方式）",
    "客戶授權軟體代安裝",
    "繪圖／3D軟體專案",
    "整批環境設定",
  ],
  network: ["網路配線", "Wi-Fi規劃與設定", "現場連線測試", "工程師駐點支援"],
  delivery: [
    "原專人運送與網路驅動設定（800元／次）",
    "專人送裝",
    "到期回收",
    "物流來回",
    "額外搬運／設定",
  ],
  urgent: ["優先整備", "當日專送調度", "夜間／假日施工", "大量臨時需求"],
  custom: ["特殊項目人工報價"],
};
function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}
function PricingChoice({ value, onChange }: { value: "standard" | "custom"; onChange: (value: "standard" | "custom") => void }) {
  return <div className="pricing-choice" role="group" aria-label="計價方式（擇一）">
    <button type="button" aria-pressed={value === "standard"} className={value === "standard" ? "selected" : ""} onClick={() => onChange("standard")}><strong>公版計價</strong><span>依既有方案及期數計算</span></button>
    <button type="button" aria-pressed={value === "custom"} className={value === "custom" ? "selected" : ""} onClick={() => onChange("custom")}><strong>客製化報價</strong><span>自行填每台整段基本租金</span></button>
  </div>;
}
function CustomerDocument({ text }: { text: string }) {
  return <div className="customer-document" dangerouslySetInnerHTML={{ __html: customerDocumentHtml(text) }} />;
}
function MoneyInput({ prefix = "currency", ...props }: React.InputHTMLAttributes<HTMLInputElement> & { prefix?: "currency" | "percent" | "delivery" }) {
  return <span className="money-input"><span className="money-prefix" aria-hidden="true">{prefix === "delivery" ? <Truck size={20} /> : prefix === "percent" ? "%" : "NT$"}</span><input type="number" inputMode="decimal" {...props} /></span>;
}
function download(name: string, text: string, type: string) {
  const u = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
const HELP = [
  {
    "title": "登入與員工分工",
    "lead": "先用本人帳號登入；助理與已開通同等權限的工程師可直接作業。",
    "steps": [
      "打開要使用的程式，按「團隊紀錄」。維修入口可能顯示「使用員工帳號／團隊紀錄」。輸入本人公司電子郵件及目前的登入密碼。",
      "檢測與維修按「登入團隊」；租賃按「登入租賃團隊」。三套共用同一組帳號，但各網站須分別登入。",
      "登入保存方式：平常選24小時；個人專用電腦可選30天；共用電腦選「僅本次登入」，離開時按登出。",
      "登入後核對身分：助理通常顯示「客服／行政」；已開通的工程師顯示「工程師（助理同等作業權限）」。",
      "助理與已開通工程師都能在三套估價、看客戶預覽、保存到團隊、查看及載入同團隊共用案件、複製及列印。不必等主管登入或核准。",
      "同事要接手時先保存到團隊；接手者從共用清單載入，修改後再保存新版。本機草稿、複製及列印不等於已保存共用。"
    ],
    "notes": [
      [
        "主管才有的功能",
        "新增／停用員工、調整權限、維護維修公司價目、發布／修改公司公告、查看主管私有成本及後台管理紀錄。一般員工不會取得這些管理權限。"
      ],
      [
        "登入失敗怎麼辦",
        "先手動輸入目前密碼，避免瀏覽器帶入舊密碼。仍失敗請聯絡主管，或按「忘記密碼／寄送重設信」；自行重設頁的新密碼需至少12字元。"
      ]
    ]
  },
  {
    "title": "中央確認與複製：照著做",
    "lead": "三套操作相同。看到成功提示，才表示自動複製已完成。",
    "steps": [
      "先看「客戶報價預覽」，核對客戶、服務、費用及備註，再按「複製客戶報價」。",
      "未保存或有漏填時，畫面中央會出現「交付客戶報價前確認」。如果已保存且資料齊全，可能直接複製，不再跳確認。",
      "建議選「保存到團隊並繼續」；只是先傳目前試算，可選「只輸出目前畫面」。後者不會替你保存共用。",
      "看到「已複製客戶報價」成功提示後，貼到LINE或訊息。再核對一次內容，才傳給客戶。",
      "若出現「手動複製客戶報價」，按「選取全部文字」，再長按已選文字，選手機的「複製」。電腦可按Ctrl+C，Mac按Command+C。",
      "手動複製後貼到LINE確認，再按「完成／關閉」。關閉視窗本身不等於複製；成功提示與內部提醒都不要當成報價傳出。"
    ],
    "notes": [
      [
        "仍不能複製",
        "LINE等內建瀏覽器可能限制剪貼簿。用選單的「在瀏覽器開啟」，改以Chrome或Safari開啟正式網站，再登入並操作。"
      ],
      [
        "保存失敗怎麼辦",
        "確認視窗會顯示離線、版本衝突等原因，且不會繼續複製。按返回修改或處理原因後重試；不要連續重複按。"
      ]
    ]
  },
  {
    "title": "三套統一：保存、確認與複製",
    "lead": "經辦直接報價，不用等主管核准。",
    "steps": [
      "先看「客戶報價預覽」，核對客戶、服務、費用及備註，再按「複製客戶報價」。",
      "未保存或有漏填時，畫面中央會出現「交付客戶報價前確認」。如果已保存且資料齊全，可能直接複製，不再跳確認。",
      "建議選「保存到團隊並繼續」；只是先傳目前試算，可選「只輸出目前畫面」。後者不會替你保存共用。",
      "看到「已複製客戶報價」成功提示後，貼到LINE或訊息。再核對一次內容，才傳給客戶。",
      "若出現手動複製視窗，按「選取全部文字」，再長按選「複製」。詳細步驟看第8、12、17頁。"
    ],
    "notes": [
      [
        "共用與本機不同",
        "本機草稿只留在這個瀏覽器；只輸出目前畫面也不等於保存到團隊。檢測、維修、租賃各自獨立計費。"
      ],
      [
        "主管權限不變",
        "助理與已開通同等權限的工程師可估價、共用、複製及列印；主管維護員工、公司價目與公告，事後查閱紀錄。"
      ]
    ]
  },
  {
    "title": "租賃：電話接單",
    "lead": "先問需求，再用同一張單加入多個品項。",
    "steps": [
      "問設備、數量、用途、起租與歸還日期。",
      "問軟體、網路環境、現場安裝、收送及是否急件。",
      "填客戶、聯絡方式、報價人員與交付地點。",
      "不知道的費用先留待估，確認免收才填0。",
      "起租與歸還日期改動後，請核對各項計費期數，再按「已核對期數與金額」。日期不會自動改價；客製整段金額也保持原值。"
    ],
    "notes": [
      [
        "原服務規則",
        "所有租賃含維修及耗材；送裝、回收另計，租期1天至3年。"
      ],
      [
        "交期",
        "先確認庫存與人員，才向客戶承諾交付時間。"
      ],
      [
        "日期提醒",
        "歸還早於起租、租期超過3年須修正；有效期限已過或補登舊案則提醒確認，不會自行改日期。"
      ]
    ]
  },
  {
    "title": "租賃：公版與客製化計價",
    "lead": "每個設備品項只採一種計價，不會把公版與客製價相加。",
    "steps": [
      "在「加入設備與服務」先選公版計價或客製化報價，再選設備並按「加入本張報價」。",
      "公版計價：核對台數與計費期數，系統依既有方案計算。半年填6個月、全年填12個月；日期不會自動改期數。",
      "客製化報價：填「每台整段基本租金」及必填的報價說明。不要填整批總額，也不要再乘天數。",
      "例如每台租15天共1,800元、3台：金額填1800，數量填3，期數填15天；基本租金共5,400元。",
      "客製價取代公版基本租金，仍乘台數；印表機超印費照原規則另計。切回公版會清除客製金額及說明。",
      "軟體、網路工程及特殊項目用人工單價，核對單位、期數與數量；空白為待估，確認免費才填0。"
    ],
    "notes": [
      [
        "避免重複折扣",
        "客製價預設不參加整案優惠。若另有約定，才到該品項「其他設定」勾選可優惠。"
      ],
      [
        "先存本機也可以",
        "客製金額未填可先存本機草稿；補齊金額後再保存團隊。已含螢幕或軟體不要重複加入品項。"
      ]
    ]
  },
  {
    "title": "租賃：收送與押金怎麼填",
    "lead": "租金、收送費及押金分開看，押金不加入租金。",
    "steps": [
      "到STEP 03選交付方式。選自取自還不會自動收送；若原本有收送品項，請核對後手動移除。",
      "需要送裝時按「＋送裝費」，沿用公版800元／次，可依約改價。需要回收再按「＋回收費」，填本次約定金額。",
      "逐項核對收送名稱、每次費用、份數／數量、計費次數及服務範圍。例：送裝600、回收600，兩項各填600、數量1、次數1。",
      "在獨立押金區選「另收押金／免收押金／待確認」。另收時填整張報價的押金總額，不是每台押金。",
      "可按「帶入參考總額」再調整。參考額已乘公版設備台數，尚未含人工設備；免收需填原因，0元也須說明。",
      "核對稅額、付款安排及報價有效期限。租金2,700元加押金4,000元是分列的約定，不是把租金改成6,700元。"
    ],
    "notes": [
      [
        "費用別漏填",
        "選交付方式不會自動加費。回收沒有預設價格，未知留空；相同快捷項目不會重複加入。"
      ],
      [
        "圖示怎麼看",
        "貨車是收送費、NT$是金額。欄位只輸入數字；押金帶入參考不代表已收款。"
      ]
    ]
  },
  {
    "title": "租賃：選用優惠與保存共用",
    "lead": "已談好客製價時，通常不用再填一次優惠。",
    "steps": [
      "需要折扣時展開「設備優惠（選用）」。選固定減免金額，或百分比；填10表示減10%，不是打1折。",
      "只優惠有勾選的設備基本租金。軟體、工程、收送、急件、碳粉及超印不參加；客製價預設不參加。",
      "有優惠必填原因。要取消整案優惠按「取消本次優惠」；這不會改掉品項本身的客製價。",
      "核對客戶預覽與內部待辦。按「團隊紀錄」，再按「保存到團隊」，成功提示才代表共用保存完成。",
      "同事從共用清單搜尋客戶或單號，載入後修改並保存新版；不要用舊版本覆蓋同事的新內容。",
      "查看共用租賃報價：開「團隊紀錄」，找到客戶或單號；按「查看版本與明細」查看，或按「載入修改」再按「確認載入共用版本」。助理與已開通工程師都可操作。"
    ],
    "notes": [
      [
        "主管忙也可作業",
        "助理與已開通同等權限的工程師可直接報價，不必等主管登入或核准。"
      ],
      [
        "保存不是預約或收款",
        "保存報價不會保留庫存、自動安排出車或自動收取押金。網路失敗先保留本機草稿。"
      ]
    ]
  },
  {
    "title": "租賃：中央確認與客戶輸出",
    "lead": "租金、押金與收送分清楚，複製前再確認。",
    "steps": [
      "核對客戶預覽的設備、公版／客製金額、租期、送裝、回收及另列押金，再按複製客戶報價。",
      "未保存或有漏填時，畫面中央會出現「交付客戶報價前確認」。如果已保存且資料齊全，可能直接複製，不再跳確認。",
      "建議選「保存到團隊並繼續」；只是先傳目前試算，可選「只輸出目前畫面」。後者不會替你保存共用。",
      "看到「已複製客戶報價」成功提示後，貼到LINE或訊息。再核對一次內容，才傳給客戶。",
      "若出現「手動複製客戶報價」，按「選取全部文字」，再長按已選文字，選手機的「複製」。電腦可按Ctrl+C，Mac按Command+C。",
      "貼上核對後才傳給客戶。紙本按列印客戶報價，或下載文字；手動視窗的完成／關閉不會替你複製。"
    ],
    "notes": [
      [
        "保存失敗",
        "視窗會留下原因，不會誤顯示複製成功。團隊保存也不等於已保留庫存、出車或收取押金。 待估費用未含於合計，須先告知客戶。"
      ],
      [
        "仍不能複製",
        "LINE等內建瀏覽器可能限制剪貼簿。用選單的「在瀏覽器開啟」，改以Chrome或Safari開啟正式網站，再登入並操作。"
      ],
      [
        "從共用案件輸出",
        "在團隊紀錄可按「複製客戶報價」；查看版本後也可按「複製此案客戶報價」或「下載／列印客戶報價」。下載的是可列印HTML，開啟後按「列印報價」。"
      ]
    ]
  },
  {
    "title": "公司公告：三套同步",
    "lead": "主管寫一次，同事在三套頁面上方都能看到。",
    "steps": [
      "主管登入後，在頁面上方「公司公告」展開「主管：發布／管理公告」。",
      "填標題與內容，按「發布公告」。只能填純文字，不需要排版。",
      "三套程式約30秒內更新；一般同事只需閱讀，不必打卡。",
      "要修改時選既有公告，改字後發布；不再適用時按下架，異動紀錄仍保留。"
    ],
    "notes": [
      [
        "避免重複貼",
        "同一團隊三套共用公告，不必每套各發一次。"
      ],
      [
        "沒有主管登入",
        "已發布的公告仍可顯示；沒有公告也不影響報價。"
      ]
    ]
  }
];
export default function App() {
  const [q, setQ] = useState<Quote>(newQuote);
  const [kind, setKind] = useState<Kind>("equipment");
  const [planId, setPlanId] = useState(PLANS[0].id);
  const [addPricing, setAddPricing] = useState<"standard" | "custom">("standard");
  const [manual, setManual] = useState(MANUAL.equipment[0]);
  const [editing, setEditing] = useState("");
  const [undo, setUndo] = useState<Line | null>(null);
  const [replace, setReplace] = useState<"new" | "load" | null>(null);
  const [message, setMessage] = useState(
    "開始接聽需求，未知費用先留待估。保存草稿只在本機瀏覽器。",
  );
  const [paste, setPaste] = useState("");
  const [pendingImport, setPendingImport] = useState<Quote | null>(null);
  const [teamOpen, setTeamOpen] = useState(true);
  const [teamStarted, setTeamStarted] = useState(true);
  const [quoteAccess,setQuoteAccess]=useState(false);
  const onAccess=useCallback((allowed:boolean)=>{setQuoteAccess(allowed);if(!allowed){closeCustomerDialogs();setTeamOpen(true);}},[]);
  const [resetKey, setResetKey] = useState(0);
  const file = useRef<HTMLInputElement>(null),
    help = useRef<HTMLDialogElement>(null),
    helpBtn = useRef<HTMLButtonElement>(null);
  const teamApi=useRef<{save:()=>Promise<any>}>(null);
  const currentQuote=useRef(q);currentQuote.current=q;
  const [savedInfo,setSavedInfo]=useState({key:'',label:'尚未保存到團隊'});
  const [outputRequest,setOutputRequest]=useState<{mode:string,key:string}|null>(null);
  const [workflowBusy,setWorkflowBusy]=useState(false);
  const outputDialog=useRef<HTMLDialogElement>(null),outputRunning=useRef(false);
  const [outputMessage,setOutputMessage]=useState('');
  useEffect(()=>{const dialog=outputDialog.current;if(outputRequest){if(!dialog?.open)dialog?.showModal?.();}else if(dialog?.open)dialog.close();},[outputRequest]);
  const [datesChanged,setDatesChanged]=useState(false);
  const [printText,setPrintText]=useState('');
  useEffect(()=>{if(!quoteAccess){setOutputRequest(null);closeCustomerDialogs();}},[quoteAccess]);
  const i = q.inquiry;
  const s = calculateQuote(q);
  const text = quoteText(q);
  const key=quoteFingerprint(q);
  const dates=dateHints({...i,lines:q.lines});
  const workflowWarnings=[...new Set([...s.checks,...dates.warnings,...(datesChanged?['租期日期已變更，請核對各項計費期數；系統未自動改價']:[])])];
  const workflowErrors=[...dates.errors,...s.checks.filter(t=>/優惠數值格式|優惠不可超過|超過支援上限/.test(t))];
  q.lines.forEach((l,n)=>{for(const [label,value] of [['數量',l.qty],['計費期數',l.periods],['單價',l.price],['客製金額',l.override],['印量',l.pages]]){
    if(value && value!=='待估' && (!Number.isFinite(Number(value))||Number(value)<0))workflowErrors.push(`第${n+1}項${label}須為有效非負數字`);
  }});
  const isUnsaved=savedInfo.key!==key;
  async function saveToTeam(){
    if(workflowBusy)throw Error('正在處理，請稍候');
    if(!teamApi.current)throw Error('團隊功能尚未就緒，請先登入');
    if(workflowErrors.length)throw Error(workflowErrors.join('；'));
    setWorkflowBusy(true);try{return await teamApi.current.save();}finally{setWorkflowBusy(false);}
  }
  function requestOutput(mode:string){
    setOutputMessage('');if(isUnsaved||workflowWarnings.length||workflowErrors.length){setOutputRequest({mode,key});}
    else void deliver(mode,q).catch(e=>setMessage(e.message));
  }
  async function deliver(mode:string,value:Quote){
    if(!quoteAccess)throw Error('請先登入員工帳號');
    const content=quoteText(value);
    if(mode==='copy'){await copyCustomerQuote(content,setMessage,{navigator,document});return;}
    else if(mode==='text')download(`${value.id}.txt`,content,'text/plain;charset=utf-8');
    else {flushSync(()=>setPrintText(content));window.print();}
    setMessage(mode==='copy'?'✓ 已複製客戶報價。':mode==='text'?'已下載客戶報價文字。':'已開啟客戶報價列印。');
  }
  async function confirmOutput(withSave:boolean){
    if(!outputRequest||workflowBusy||outputRunning.current)return;
    if(outputRequest.key!==quoteFingerprint(currentQuote.current)){setOutputRequest(null);setMessage('確認期間內容已變更，請重新按輸出');return;}
    if(workflowErrors.length)return;
    const submitted=structuredClone(currentQuote.current);outputRunning.current=true;setOutputMessage(withSave?'正在保存到團隊…':'正在準備客戶報價…');
    try{
      let value=submitted;
      if(withSave){const document=await saveToTeam();value=document.snapshot.quote;}
      const sameContent=(a:Quote,b:Quote)=>quoteFingerprint({...a,id:''})===quoteFingerprint({...b,id:''});
      if(!sameContent(currentQuote.current,submitted))throw Error('保存期間內容已變更，請核對目前畫面後重新輸出');
      await deliver(outputRequest.mode,value);setOutputRequest(null);
    }catch(e){const message=e?.message || '輸出未完成，原輸入已保留。';setMessage(message);setOutputMessage(message);}finally{outputRunning.current=false;}
  }
  function edit(fn: (v: Quote) => Quote) {
    setQ((prev) => {
      const next = fn(prev);
      return { ...next, inquiry: { ...next.inquiry, reviewed: false } };
    });
  }
  function iq(key: keyof Inquiry, value: string | boolean) {
    if(key==="start"||key==="end")setDatesChanged(true);
    if (key === "reviewed")
      setQ((prev) => ({
        ...prev,
        inquiry: { ...prev.inquiry, reviewed: value as boolean },
      }));
    else
      edit((prev) => ({ ...prev, inquiry: { ...prev.inquiry, [key]: value } }));
  }
  function line(id: string, patch: Partial<Line>) {
    edit((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  }
  function add() {
    if (q.lines.length >= 100) {
      setMessage("最多100項，請另開報價");
      return;
    }
    const l = makeLine(
      kind,
      kind === "equipment" && planId !== "manual" ? planId : "",
    );
    if (!l.planId) {
      l.name = manual;
      if (kind === "equipment") l.unit = "天";
      if (kind === "delivery" && manual.startsWith("原專人")) {
        l.price = "800";
        l.scope =
          "原800元／次運送與網路驅動設定；請註明本次涵蓋地點與設定台數，回收另計。";
      }
    }
    const added = l.planId && addPricing === "custom" ? changePricingMode(l, "custom") : l;
    edit((prev) => ({ ...prev, lines: [...prev.lines, added] }));
    setEditing(l.id);
    setMessage("已加入「" + l.name + "」，請確認數量、期數及範圍。");
  }
  function addDelivery(name: string, price: string) {
    if (q.lines.length >= 100) { setMessage("最多100項，請另開報價"); return; }
    if (q.lines.some(l => l.kind === "delivery" && l.name === name)) { setMessage("此收送項目已加入，請在下方直接修改，避免重複計費。"); return; }
    const item = makeLine("delivery");
    Object.assign(item, { name, price, scope: name === "送裝與網路驅動設定" ? "送裝與網路驅動設定。" : "租期屆滿後回收設備。" });
    edit(v => ({ ...v, lines: [...v.lines, item] }));
    setMessage("已加入「" + name + "」，請在收送區確認金額與範圍。");
  }
  function save() {
    try {
      localStorage.setItem(STORAGE, JSON.stringify(q));
      setMessage("本機草稿已保存；不會自動共用給同事。換電腦前請下載備份。");
    } catch {
      setMessage("保存失敗：儲存空間不足或被停用，請立即下載備份。");
    }
  }
  function replaceNow() {
    try {
      if (replace === "new") {setQ(newQuote());setSavedInfo({key:'',label:'尚未保存到團隊'});setDatesChanged(false);setPrintText('');}
      else {
        const v = localStorage.getItem(STORAGE);
        if (!v) throw Error("沒有已保存的草稿");
        setQ(restoreQuote(v));
      }
      setResetKey((v) => v + 1);
      setEditing("");
      setUndo(null);
      setMessage("畫面已替換，尚未覆寫本機保存；請重新核對。");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "載入失敗");
    }
    setReplace(null);
  }
  function copy() { requestOutput('copy'); }
  function importText(value: string) {
    try {
      if (value.length > 2000000) throw Error("備份過大");
      setPendingImport(restoreQuote(value));
      setMessage("備份格式已通過，請在頁首確認是否替換目前畫面。");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "匯入失敗，原內容保留",
      );
    }
  }
  const input = (
    key: keyof Inquiry,
    label: string,
    type = "text",
    placeholder = "",
  ) => {
    const Control = key === "deposit" ? MoneyInput : "input";
    return (
    <Field label={label}>
      <Control
        type={type}
        value={String(i[key])}
        maxLength={500}
        placeholder={placeholder}
        onInput={
          type === "date" || type === "datetime-local"
            ? (e) => iq(key, e.currentTarget.value)
            : undefined
        }
        onChange={(e) => iq(key, e.target.value)}
      />
    </Field>
  );};
  const area = (key: keyof Inquiry, label: string, placeholder = "") => (
    <Field label={label}>
      <textarea
        value={String(i[key])}
        maxLength={2000}
        placeholder={placeholder}
        onChange={(e) => iq(key, e.target.value)}
      />
    </Field>
  );
  const select = (key: keyof Inquiry, label: string, options: string[]) => (
    <Field label={label}>
      <select value={String(i[key])} onChange={(e) => iq(key, e.target.value)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </Field>
  );
  return (
    <div className="app-shell">
      <style>{CUSTOMER_DOCUMENT_CSS}</style>
      <header className="app-header">
        <div className="brand">
          <span className="brand-icon">
            <Calculator size={26} />
          </span>
          <div>
            <p className="eyebrow">永捷系統科技 · 內部報價工具</p>
            <h1>
              租賃詢價與多品項報價 <span>v2.2.7</span>
            </h1>
            <p>先問需求，再逐項估價；特殊服務保留人工確認。</p>
          </div>
        </div>
        <div className="toolbar">
          <button
            className="primary"
            onClick={() => (setTeamStarted(true), setTeamOpen(true))}
          >
            團隊紀錄
          </button>
          <button ref={helpBtn} onClick={() => help.current?.showModal()}>
            <BookOpen size={17} />
            操作說明
          </button>
          <button disabled={!quoteAccess} onClick={save}>
            <Save size={17} />
            本機備援草稿
          </button>
          <button disabled={!quoteAccess} onClick={() => setReplace("load")}>載入草稿</button>
          <button disabled={!quoteAccess} onClick={() => setReplace("new")}>另開新詢價</button>
        </div>
      </header>
      <p className="policy">
        所有租賃含維修及耗材 · 送裝／回收另計 · 租期1天～3年 · 原設備價格保留
      </p>
      <p className="notice" role="status">
        {message}
      </p>
      {quoteAccess && replace && (
        <div className="confirm-box" role="alert">
          <p>替換目前畫面前，請先保存或下載備份。</p>
          <button onClick={replaceNow}>
            確認{replace === "new" ? "另開新詢價" : "載入草稿"}
          </button>
          <button disabled={!quoteAccess} onClick={() => setReplace(null)}>取消</button>
        </div>
      )}
      {quoteAccess && pendingImport && (
        <div className="confirm-box" role="alert">
          <p>
            備份 {pendingImport.id}（{pendingImport.lines.length}
            個品項）已通過檢查。匯入會替換目前畫面，請先保存或下載原內容。
          </p>
          <button
            onClick={() => {
              setQ(pendingImport);
              setResetKey((v) => v + 1);
              setPendingImport(null);
              setEditing("");
              setUndo(null);
              setPaste("");
              setMessage("備份已載入，請重新核對；尚未覆寫本機保存。");
            }}
          >
            確認匯入並替換畫面
          </button>
          <button onClick={() => setPendingImport(null)}>取消匯入</button>
        </div>
      )}
      <Suspense fallback={<p role="status">載入團隊功能…</p>}>
        {teamStarted && (
          <TeamWorkspace
            open={teamOpen}
            onClose={() => setTeamOpen(false)}
            onAccess={onAccess}
            onScopeChange={()=>setSavedInfo({key:'',label:'尚未保存到目前團隊'})}
            onController={api=>{teamApi.current=api;}}
            onSaved={document=>setSavedInfo({key:quoteFingerprint(document.snapshot.quote),label:`已保存到團隊 · 第${document.head.revision}版 · ${new Date().toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})} · ${document.snapshot.quote.inquiry.staff || '本次經辦'}`})}
            quote={q}
            resetKey={resetKey}
            onLoad={(loaded) => {
              setQ(loaded);setDatesChanged(false);setSavedInfo({key:quoteFingerprint(loaded),label:"已載入團隊保存版本"});
              setEditing("");
              setUndo(null);
              setPendingImport(null);
              setReplace(null);
              setMessage(
                "已載入共用報價；修改後請同步，共用輸出會核對最新保存版本。",
              );
            }}
            onCanonical={(submitted, canonical) => {
              setQ((current) =>
                current.id === submitted.id
                  ? { ...current, id: canonical.id }
                  : current,
              );
            }}
            onClear={() => {
              setSavedInfo({key:"",label:"尚未保存到團隊"});setOutputRequest(null);setQ(newQuote());
              setEditing("");
              setResetKey((v) => v + 1);
            }}
          />
        )}
      </Suspense>
      {!quoteAccess && <section className="card"><h2>請先使用員工帳號登入</h2><p>主管、客服／行政與已開通助理權限的工程師登入後可估價。三套程式使用同一組帳號，各網站請分別登入。</p><a href="https://yongjiesystems.github.io/testing/?tab=warranty">公開保固與驅動查詢</a></section>}
      {quoteAccess && <>
      <div className="workspace">
        <main>
          <section className="card">
            <div className="section-title">
              <span className="step-icon">
                <Phone size={19} />
              </span>
              <div>
                <p className="eyebrow">STEP 01 · 接電話先問</p>
                <h2>客戶與使用需求</h2>
              </div>
            </div>
            <div className="form-grid">
              {input("customer", "客戶／公司名稱")}
              {input("contact", "聯絡人")}
              {input("phone", "聯絡電話", "tel")}
              {input("staff", "報價人員")}
              {input(
                "purpose",
                "用途／工作內容",
                "text",
                "例如：教育訓練、短期辦公、3D繪圖",
              )}
              {input("readyAt", "最晚送達／安裝完成時間", "datetime-local")}
              {input("start", "起租日期", "date")}
              {input("end", "歸還日期", "date")}
              {datesChanged && <p className="helper" role="status">租期已變更，請核對各項計費期數；客製化整段金額不會自動更改。<button type="button" onClick={()=>setDatesChanged(false)}>已核對期數與金額</button></p>}
            </div>
            <p className="helper">
              日期記錄約定期間，不會自動更改費用。天數、月數需逐項確認；半年填6個月，全年填12個月，原月租不自動打折。最長3年。
            </p>
            <details className="extra">
              <summary>軟體、網路與現場條件（可先記錄）</summary>
              <div className="form-grid">
                {area(
                  "software",
                  "軟體／版本／授權來源",
                  "客戶自備授權？需安裝哪個版本與外掛？",
                )}
                {area(
                  "network",
                  "網路需求",
                  "是否已有網路？同時連線台數？需配線、Wi-Fi或上網線路？",
                )}
                {area("access", "樓層／電梯／進場限制")}
                <Field label="加入常用客戶備註（可修改）"><select value="" onChange={e=>{try{iq('notes',appendTemplate(i.notes,e.target.value,2000));}catch(error){setMessage(error.message);}}}><option value="">選擇範本，加入後請依本案修改</option>{RENTAL_TEMPLATES.map(t=><option key={t} value={t}>{t}</option>)}</select></Field>
              {area("notes", "其他需求與備註")}
              </div>
            </details>
          </section>
          <section className="card">
            <div className="section-title">
              <span className="step-icon">
                <ClipboardList size={20} />
              </span>
              <div>
                <p className="eyebrow">STEP 02 · 同一張報價一起估</p>
                <h2>加入設備與服務</h2>
              </div>
            </div>
            <div className="kind-tabs" aria-label="品項類別">
              {(Object.keys(KIND_NAMES) as Kind[]).filter(k => k !== "delivery").map((k) => (
                <button
                  key={k}
                  aria-pressed={kind === k}
                  className={kind === k ? "selected" : ""}
                  onClick={() => {
                    setKind(k);
                    setManual(MANUAL[k][0]);
                  }}
                >
                  {KIND_NAMES[k]}
                </button>
              ))}
            </div>
            {kind === "equipment" && planId !== "manual" && <><h3 className="pricing-label">新加入設備的計價方式</h3><PricingChoice value={addPricing} onChange={setAddPricing} /></>}
            <div className="add-item">
              {kind === "equipment" ? (
                <>
                  <Field label={addPricing === "custom" ? "選設備規格（基本租金自行填寫）" : "選公版設備方案"}>
                    <select
                      value={planId}
                      onChange={(e) => setPlanId(e.target.value)}
                    >
                      {[...new Set(PLANS.map((p) => p.group))].map((g) => (
                        <optgroup key={g} label={g}>
                          {PLANS.filter((p) => p.group === g).map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}{addPricing === "standard" ? "｜" + (p.tier
                                ? "首日850，續日150"
                                : money(p.rate) +
                                  "／" +
                                  (p.id === "laser-cm" ? "色" : p.unit)) : ""}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                      <option value="manual">
                        螢幕／網路設備／特殊租期（人工報價）
                      </option>
                    </select>
                  </Field>
                  {planId === "manual" && (
                    <Field label="人工設備項目">
                      <select
                        value={manual}
                        onChange={(e) => setManual(e.target.value)}
                      >
                        {MANUAL.equipment.map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </Field>
                  )}
                </>
              ) : (
                <Field label="常用服務或特殊項目">
                  <select
                    value={manual}
                    onChange={(e) => setManual(e.target.value)}
                  >
                    {MANUAL[kind].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </Field>
              )}
              <button className="primary" onClick={add}>
                <Plus size={18} />
                加入本張報價
              </button>
            </div>
            <p className="helper">
              每項只採用一種計價方式。公版價格不變；客製化基本租金取代公版基本租金，不會相加。收送請在STEP 03填寫，未知金額先留空。
            </p>
            {kind === "urgent" && (
              <p className="callout">
                先確認庫存、人員與可完成時間，再估優先整備、專送或特殊時段費；同一段工時不可重複收費。
              </p>
            )}
            {kind === "software" && (
              <p className="callout">
                軟體授權費與代安裝費分開列；繪圖／3D軟體先確認適用授權及相容性。套裝已含的項目不要重複加價。
              </p>
            )}
            {kind === "network" && (
              <p className="callout">
                網路設備租金、配線、設定、上網線路及駐點分開估。Wi-Fi設備不代表已含網際網路或全場覆蓋。
              </p>
            )}
            <div className="line-list">
              {!q.lines.length && (
                <div className="empty">
                  <ClipboardList size={28} />
                  <p>尚未加入品項</p>
                  <span>同一張單可加入主機、螢幕、軟體、網路及收送。</span>
                </div>
              )}
              {q.lines.map((l, n) => {
                if (l.kind === "delivery") return null;
                const r = s.rows[n],
                  p = PLANS.find((v) => v.id === l.planId);
                return (
                  <article key={l.id} className="line-card">
                    <div className="line-heading">
                      <div>
                        <span className="tag">{KIND_NAMES[l.kind]}{l.planId ? " · " + (pricingMode(l) === "custom" ? "客製化報價" : "公版計價") : " · 人工報價"}</span>
                        <h3>
                          {n + 1}. {l.name || "未命名項目"}
                        </h3>
                        <p>
                          {l.qty}件 × {l.periods}
                          {p?.id === "laser-cm" ? "色" : l.unit}
                        </p>
                      </div>
                      <div className="line-actions">
                        <strong className={r.amount === null ? "pending" : ""}>
                          {r.amount === null ? "待估／需修正" : money(r.amount)}
                        </strong>
                        <button
                          aria-label={`編輯第${n + 1}項`}
                          aria-expanded={editing === l.id}
                          onClick={() =>
                            setEditing(editing === l.id ? "" : l.id)
                          }
                        >
                          {editing === l.id ? "收起" : "編輯"}
                        </button>
                        <button
                          className="quiet"
                          aria-label={`移除第${n + 1}項`}
                          onClick={() => {
                            setUndo(l);
                            edit((v) => ({
                              ...v,
                              lines: v.lines.filter((row) => row.id !== l.id),
                            }));
                          }}
                        >
                          移除
                        </button>
                      </div>
                    </div>
                    {editing === l.id && (
                      <div className="line-editor">
                        {p && <><h4 className="pricing-label">本項計價方式（擇一）</h4><PricingChoice value={pricingMode(l)} onChange={mode => line(l.id, changePricingMode(l, mode))} /></>}
                        {pricingMode(l) === "custom" && <div className="custom-price-box">
                          <h4>客製化金額</h4>
                          <div className="form-grid">
                            <Field label={l.kind === "equipment" ? "每台整段基本租金（不含超印）" : "每項整段服務費"} hint="填單台整段金額，不要再乘台數或天數。確認免費才填0。">
                              <MoneyInput min="0" max="10000000" step="0.01" value={l.override === "待估" ? "" : l.override} placeholder="例如：每台租15天共1,800元，填1800" onChange={e => line(l.id, { override: e.target.value || "待估" })} />
                            </Field>
                            <Field label="客製化報價說明（必填）"><input value={l.overrideReason} maxLength={500} placeholder="例如：本次15天專案價" onChange={e => line(l.id, { overrideReason: e.target.value })} /></Field>
                          </div>
                          <p className="helper">本項基本費＝每台整段金額 × {l.qty || "待填"}台；計費期數只記錄租期，不會再乘一次。超印費依原規則另計。此價預設不參加整案優惠。金額待填時可先存本機草稿，填好再保存團隊。</p>
                        </div>}
                        <div className="form-grid">
                          <Field label="項目名稱">
                            <input
                              value={l.name}
                              maxLength={200}
                              onChange={(e) =>
                                line(l.id, { name: e.target.value })
                              }
                            />
                          </Field>
                          <Field label="數量（設備台數／服務數量）">
                            <input
                              type="number"
                              min="1"
                              max="1000"
                              step="1"
                              value={l.qty}
                              onChange={(e) =>
                                line(l.id, { qty: e.target.value })
                              }
                            />
                          </Field>
                          <Field
                            label={
                              p?.id === "laser-cm"
                                ? "每台購買色數"
                                : "計費期數（天／月／次數）"
                            }
                          >
                            <input
                              type="number"
                              min="1"
                              max={p?.tier ? 15 : l.unit === "月" ? 36 : 1096}
                              step="1"
                              value={l.periods}
                              onChange={(e) =>
                                line(l.id, { periods: e.target.value })
                              }
                            />
                          </Field>
                          {p && pricingMode(l) === "standard" ? (
                            <Field label="原價計費說明">
                              <output>
                                {p.tier
                                  ? "首日850元，續日150元"
                                  : money(p.rate) +
                                    "／" +
                                    (p.id === "laser-cm" ? "色" : p.unit)}
                              </output>
                            </Field>
                          ) : !p && pricingMode(l) === "standard" ? (
                            <>
                              <Field label="計費單位">
                                <select
                                  value={l.unit}
                                  onChange={(e) =>
                                    line(l.id, { unit: e.target.value })
                                  }
                                >
                                  {[
                                    "次",
                                    "天",
                                    "月",
                                    "小時",
                                    "點",
                                    "趟",
                                    "人日",
                                  ].map((v) => (
                                    <option key={v}>{v}</option>
                                  ))}
                                </select>
                              </Field>
                              <Field label="人工單價（未知留空）">
                                <MoneyInput
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  max="10000000"
                                  value={l.price}
                                  placeholder="待估"
                                  onChange={(e) =>
                                    line(l.id, { price: e.target.value })
                                  }
                                />
                              </Field>
                            </>
                          ) : null}
                          {p?.usage !== undefined && (
                            <Field label="每台整段租期預估印量（彩雷含黑白＋彩色）">
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={l.pages}
                                onChange={(e) =>
                                  line(l.id, { pages: e.target.value })
                                }
                              />
                            </Field>
                          )}
                        </div>
                        {p && pricingMode(l) === "standard" && <p className="helper">{p.note}</p>}
                        {p?.tier && pricingMode(l) === "standard" && Number(l.periods) >= 6 && (
                          <p className="callout">
                            短租基本費已高於月租1,500元，可另選文書筆電月租比較；須確認適用期間與條件，不自動轉換。
                          </p>
                        )}
                        <Field label="提供客戶的規格／服務說明">
                          <textarea
                            value={l.scope.trim() ? customerLineScope(l) || (p ? "依所列設備方案提供。" : "") : ""}
                            maxLength={3000}
                            placeholder="例如：十台同址設定，不含新增配線；送裝與回收分別列項。"
                            onChange={(e) =>
                              line(l.id, { scope: e.target.value })
                            }
                          />
                        </Field>
                        <details className="extra">
                          <summary>其他設定：個別日期與優惠範圍（選填）</summary>
                          <div className="form-grid">
                            <Field label="本項起租日期（空白沿用整案）">
                              <input
                                type="date"
                                value={l.start}
                                onInput={(e) =>
                                  line(l.id, { start: e.currentTarget.value })
                                }
                                onChange={(e) =>
                                  line(l.id, { start: e.target.value })
                                }
                              />
                            </Field>
                            <Field label="本項歸還日期（空白沿用整案）">
                              <input
                                type="date"
                                value={l.end}
                                onInput={(e) =>
                                  line(l.id, { end: e.currentTarget.value })
                                }
                                onChange={(e) =>
                                  line(l.id, { end: e.target.value })
                                }
                              />
                            </Field>
                          </div>
                          {l.kind === "equipment" && p?.id !== "laser-cm" && (
                            <Check
                              label="此設備基本租金可套用整案優惠（不含超印）"
                              checked={l.discountable}
                              onChange={(v) => line(l.id, { discountable: v })}
                            />
                          )}
                        </details>
                        {!!r.errors.length && (
                          <ul className="errors">
                            {r.errors.map((e) => (
                              <li key={e}>{e}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
            {undo && (
              <button
                onClick={() => {
                  if (q.lines.length < 100) {
                    edit((v) => ({ ...v, lines: [...v.lines, undo] }));
                    setUndo(null);
                  }
                }}
              >
                <RotateCcw size={16} />
                復原剛才移除的項目
              </button>
            )}
          </section>
          <section className="card">
            <div className="section-title">
              <span className="step-number">03</span>
              <div>
                <p className="eyebrow">交付與商務條件</p>
                <h2>收送、優惠及付款</h2>
              </div>
            </div>
            <div className="terms-block">
              <h3>1. 收送安排</h3>
              <p className="helper">客戶自取自還不收收送費；送裝與回收另列，不含在租金中。選交付方式不會自動加費。</p>
              <div className="form-grid">
                {select("delivery", "交付方式", ["待確認", "客戶自取自還", "專人送裝及回收", "僅送達／回收另約", "物流寄送來回", "多地點／特殊交付"])}
                {select("urgency", "時效需求（急件費另列）", ["正常預約", "優先整備", "當日急件", "夜間／假日", "交期待確認"])}
                {i.delivery !== "客戶自取自還" && input("address", "交付地址／地點")}
              </div>
              {i.delivery !== "客戶自取自還" && <div className="toolbar delivery-shortcuts">
                <button onClick={() => addDelivery("送裝與網路驅動設定", "800")}>＋ 送裝費（公版800元／次）</button>
                <button onClick={() => addDelivery("到期回收", "")}>＋ 回收費（自行填價）</button>
              </div>}
              {q.lines.filter(l => l.kind === "delivery").map(l => <article key={l.id} className="delivery-row">
                <div className="line-heading"><h4>{l.name}</h4><button className="quiet" onClick={() => { setUndo(l); edit(v => ({ ...v, lines: v.lines.filter(row => row.id !== l.id) })); }}>移除此收送項目</button></div>
                <div className="form-grid">
                  <Field label="收送項目名稱"><input value={l.name} maxLength={200} onChange={e => line(l.id, { name: e.target.value })} /></Field>
                  <Field label={l.override ? "每份整段費用（原自訂價）" : "每次收送費（可自行改價）"} hint="空白是待估；確認免收才填0。"><MoneyInput prefix="delivery" min="0" max="10000000" step="0.01" value={l.override ? (l.override === "待估" ? "" : l.override) : l.price} placeholder="請填金額" onChange={e => line(l.id, l.override ? { override: e.target.value || "待估" } : { price: e.target.value })} /></Field>
                  <Field label="份數／數量"><input type="number" min="1" max="1000" step="1" value={l.qty} onChange={e => line(l.id, { qty: e.target.value })} /></Field>
                  <Field label="計費次數"><input type="number" min="1" max="3650" step="1" value={l.periods} onChange={e => line(l.id, { periods: e.target.value })} /></Field>
                  {l.override && <Field label="自訂費用說明"><input value={l.overrideReason} maxLength={500} onChange={e => line(l.id, { overrideReason: e.target.value })} /></Field>}
                </div>
                <Field label="收送範圍／設定內容"><textarea value={customerLineScope(l)} maxLength={3000} placeholder="例如：送裝2台至指定地點；租期屆滿後回收。" onChange={e => line(l.id, { scope: e.target.value })} /></Field>
                <p className="price-formula">本項小計：{s.rows[q.lines.indexOf(l)].amount === null ? "待估／請修正" : money(s.rows[q.lines.indexOf(l)].amount!)}</p>
                {!!s.rows[q.lines.indexOf(l)].errors.length && <p className="pending">{s.rows[q.lines.indexOf(l)].errors.join("；")}</p>}
              </article>)}
              {i.delivery === "客戶自取自還" && q.lines.some(l => l.kind === "delivery") && <p className="callout">目前仍有收送費品項，請核對是否為本案另約服務；不需要時按「移除此收送項目」，選自取不會刪除既有費用。</p>}
              {!q.lines.some(l => l.kind === "delivery") && <p className="helper">目前未加收送費。</p>}
            </div>
            <div className="terms-block deposit-block">
              <h3>2. 押金（另外收取，不算租金）</h3>
              <p className="helper">先選是否收押金，再填整張報價的押金總額。歸還後依設備狀況與約定辦理退還。</p>
              <Field label="本案押金方式"><select value={i.depositMode} onChange={e => iq("depositMode", e.target.value)}><option value="pending">待確認（先詢價）</option><option value="collect">另收押金</option><option value="waive">免收押金</option></select></Field>
              {i.depositMode === "collect" && <>
                <div className="form-grid">{input("deposit", "整張報價押金總額（元）", "number", "例如：4000")}{input("depositReason", "押金補充說明（0元須填原因）")}</div>
                <div className="deposit-reference"><span>公版設備押金參考：<strong>{money(s.suggestedDeposit)}</strong></span><button onClick={() => iq("deposit", String(s.suggestedDeposit))}>帶入參考總額</button></div>
                <p className="helper">參考額已乘設備數量，尚未包含人工設備；請核對後調整，不會自動收取。</p>
              </>}
              {i.depositMode === "waive" && input("depositReason", "免押金原因（必填）", "text", "例如：長期往來客戶，依本次約定免押金")}
              {i.depositMode === "pending" && <p className="helper">可以先保存詢價；確認報價前再補上押金安排。</p>}
            </div>
            <details className="terms-block discount-block">
              <summary><strong>3. 設備優惠（選用）</strong><span>{s.discount > 0 ? "目前減免 " + money(s.discount) : "目前不另優惠"}</span></summary>
              <p className="helper">已談好客製價時，通常不必再填優惠。只折抵勾選設備的基本租金，不折收送、軟體、工程、急件、耗材及超印。</p>
              <div className="form-grid">
                <Field label="優惠方式"><select value={q.discount.type} onChange={e => edit(v => ({ ...v, discount: { ...v.discount, type: e.target.value as "amount" | "percent", value: "0" } }))}><option value="amount">減免固定金額</option><option value="percent">減免百分比（填10＝減10%）</option></select></Field>
                <Field label={q.discount.type === "percent" ? "減免百分比（0～100）" : "整張單減免金額（元）"}><MoneyInput prefix={q.discount.type === "percent" ? "percent" : "currency"} min="0" step="0.01" max={q.discount.type === "percent" ? 100 : s.discountBase} value={q.discount.value} onChange={e => edit(v => ({ ...v, discount: { ...v.discount, value: e.target.value } }))} /></Field>
              </div>
              <Field label="優惠原因（有優惠必填）"><input value={q.discount.reason} maxLength={500} placeholder="例如：同址大量租借優惠" onChange={e => edit(v => ({ ...v, discount: { ...v.discount, reason: e.target.value } }))} /></Field>
              <p className="helper">可優惠的設備基本租金合計：{money(s.discountBase)}。一次只套用一筆優惠；客製價預設不參加，若另有約定可到該品項「其他設定」勾選。</p>
              {Number(q.discount.value) !== 0 && <button onClick={() => edit(v => ({ ...v, discount: { type: "amount", value: "0", reason: "" } }))}>取消本次優惠</button>}
            </details>
            <div className="terms-block">
              <h3>4. 付款與報價期限</h3>
              <div className="form-grid">
                <Field label="稅額方式"><select value={i.tax} onChange={e => iq("tax", e.target.value)}><option value="pending">待確認</option><option value="included">報價已含稅，不另加</option><option value="exclusive">未稅，另加5%</option></select></Field>
                {input("validUntil", "報價有效至", "date")}
              </div>
              {area("payment", "付款安排／續租與提前歸還約定", "例如：交付前付清租金及押金；續租與提前歸還另約。")}
            </div>
          </section>
          <section className="card">
            <div className="section-title">
              <span className="step-number">04</span>
              <div>
                <p className="eyebrow">輸出前逐項確認</p>
                <h2>報價核對</h2>
              </div>
            </div>
            <p className="helper">
              先看客戶報價預覽，再核對費用、日期及交付約定。請在報價區按「保存到團隊」共用；複製與列印也在同一區操作。修改後再保存，保留經辦與歷史版本。
            </p>
            <Check
              label="如需配送，已分別確認送裝與回收費，並列入收送品項"
              checked={i.transportConfirmed}
              onChange={(v) => iq("transportConfirmed", v)}
            />
            <Check
              label="如含軟體，已確認授權來源、版本及安裝方式"
              checked={i.licenseConfirmed}
              onChange={(v) => iq("licenseConfirmed", v)}
            />
          </section>
          <section className="card">
            <h2>備份與匯入</h2>
            <p className="helper">
              此處只備份本機草稿；多人共用請按頁首「團隊紀錄」同步。備份含客戶資料，請依公司方式保存。
            </p>
            <div className="toolbar">
              <button
                onClick={() =>
                  download(
                    `${q.id}.json`,
                    JSON.stringify(q, null, 2),
                    "application/json",
                  )
                }
              >
                <Download size={17} />
                下載本案備份
              </button>
              <button onClick={() => file.current?.click()}>匯入備份</button>
              <input
                hidden
                ref={file}
                type="file"
                accept=".json,application/json"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    if (f.size > 2000000) throw Error("檔案過大");
                    importText(await f.text());
                  } catch (error) {
                    setMessage(
                      error instanceof Error
                        ? error.message
                        : "匯入失敗，原內容保留",
                    );
                  } finally {
                    e.target.value = "";
                  }
                }}
              />
            </div>
            <details className="extra">
              <summary>無法選檔？貼上JSON備份文字</summary>
              <Field label="JSON備份文字">
                <textarea
                  value={paste}
                  onChange={(e) => setPaste(e.target.value)}
                  placeholder="貼上下載的JSON備份內容"
                />
              </Field>
              <button onClick={() => importText(paste)}>
                檢查並匯入備份文字
              </button>
            </details>
          </section>
        </main>
        <aside className="summary-panel" aria-label="即時報價摘要">
          <div className="summary-top">
            <p className="eyebrow">即時報價摘要</p>
            <span className={"status " + (s.ready ? "ready" : "")}>
              {s.ready ? "資料已齊／可交付" : "詢價草稿／待確認"}
            </span>
            <h2>{i.customer || "新租賃詢價"}</h2>
            <section className="quote-workflow"><strong>保存與交付</strong><p role="status">{message}</p><p role="status">{savedInfo.label}{isUnsaved?' · 有內容尚未保存':''}</p>
              <button disabled={workflowBusy} onClick={()=>saveToTeam().catch(e=>setMessage(e.message))}>保存到團隊</button>
              {!!dates.errors.length && <p role="alert">{dates.errors.join('；')}</p>}
              {!!dates.warnings.length && <p>{dates.warnings.join('；')}</p>}
            </section>
            <p className="order-id">
              {q.id} · {q.lines.length}個品項
            </p>
            <div className="summary-money">
              <span>{s.ready ? "全租期費用" : "目前已估金額"}</span>
              <strong>{money(s.total)}</strong>
              <small>
                {s.pending
                  ? `另有${s.pending}項待估，非完整總價`
                  : s.ready
                    ? "押金另列；付款依本次約定"
                    : "未確認前僅供詢價，並非預約或保留設備"}
              </small>
            </div>
            <dl>
              <div>
                <dt>已估品項小計</dt>
                <dd>{money(s.subtotal)}</dd>
              </div>
              <div>
                <dt>設備租金優惠</dt>
                <dd>−{money(s.discount)}</dd>
              </div>
              <div>
                <dt>
                  {i.tax === "exclusive"
                    ? "另加5%稅額"
                    : i.tax === "included"
                      ? "已含稅"
                      : "稅額待確認"}
                </dt>
                <dd>{i.tax === "exclusive" ? money(s.tax) : "—"}</dd>
              </div>
              <div>
                <dt>另列押金</dt>
                <dd>{s.deposit === null ? "待確認" : money(s.deposit)}</dd>
              </div>
            </dl>
            <p className="summary-note">
              此處為整段租期估價，非每月帳單或到期應收。付款安排依完整文字約定。
            </p>
            {!!s.checks.length && (
              <details open className="checklist">
                <summary>還有{s.checks.length}項需要確認</summary>
                <ul>
                  {s.checks.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </details>
            )}
            <details className="text-preview customer-preview" open>
              <summary>客戶報價預覽</summary>
              <p className="helper">以下與複製、下載文字及列印內容相同。交付前請核對品項、租期、費用與必要條件。</p>
                  <CustomerDocument text={text} />
            </details>
            <button className="primary full" onClick={copy}>
              <Copy size={17} />
              複製客戶報價
            </button>
            <div className="output-buttons">
              <button
                onClick={() => requestOutput('text')}
              >
                <Download size={16} />
                下載文字
              </button>
              <button onClick={() => requestOutput("print")}>
                <Printer size={16} />
                列印客戶報價
              </button>
            </div>
          </div>
        </aside>
      </div>
      <section className="print-only">
        <CustomerDocument text={printText || text} />
      </section>
      </>}
      <dialog ref={outputDialog} className="customer-output-dialog no-print" aria-label="交付客戶報價前確認" onCancel={e=>{if(outputRunning.current)e.preventDefault();else setOutputRequest(null);}}>
        {outputRequest && <><h2>交付客戶報價前確認</h2>{outputMessage && <p role="status">{outputMessage}</p>}
          <ul>{(workflowErrors.length?workflowErrors:workflowWarnings).map(t=><li key={t}>{t}</li>)}</ul>
          {isUnsaved && <p>目前有內容尚未保存到團隊，可先保存再交付，或只輸出目前畫面。</p>}
          <div className="output-dialog-actions">{!workflowErrors.length && <>{isUnsaved && <button disabled={workflowBusy} onClick={()=>confirmOutput(true)}>保存到團隊並繼續</button>}<button disabled={workflowBusy} onClick={()=>confirmOutput(false)}>{isUnsaved?'只輸出目前畫面':'確認後繼續'}</button></>}<button disabled={workflowBusy} onClick={()=>{if(!outputRunning.current)setOutputRequest(null);}}>返回修改</button></div>
        </>}
      </dialog>
      <dialog
        ref={help}
        className="help-dialog"
        aria-labelledby="help-title"
        onClose={() => helpBtn.current?.focus()}
      >
        <header>
          <h2 id="help-title">操作說明／電話詢價步驟</h2>
          <button onClick={() => help.current?.close()}>返回報價</button>
        </header>
        <div className="manual-actions"><p><strong>座位旁參考：一頁快速操作表（A4）</strong>。第3版｜含登入與員工權限、保存、複製、列印、手機備援、網址及 QR Code。</p><a href="/manuals/quote-quick-reference-2026-12-14-v3.pdf" target="_blank" rel="noopener noreferrer">開啟／列印快速操作表</a><a href="/manuals/quote-quick-reference-2026-12-14-v3.pdf" download>下載快速操作表 PDF</a></div>
        <div className="manual-actions">
          <p>三套程式共用完整手冊｜2026/12/14 第9版・22 頁。含登入步驟、助理／工程師功能、主管專屬權限、三套網址與 QR Code、中央確認視窗、複製成功提示、手機手動複製、保存、列印及完整接案流程。</p>
          <a href="/manuals/employee-handbook-2026-12-14-v9.pdf" target="_blank" rel="noopener noreferrer">開啟／列印員工手冊 PDF</a>
          <a href="/manuals/employee-handbook-2026-12-14-v9.pdf" download>下載員工手冊 PDF</a>
        </div>
        <p>先用已開通的員工帳號登入。三套程式共用帳號，各網站分別登入；忘記密碼在登入頁按「寄送重設信」，由本人開信設定。助理與已開通同等權限的工程師可直接估價、查看及載入共用案件、複製與列印；員工管理、公司公告及維修公司價目維護仍限主管。保固與驅動查詢免登入。</p><ol>
          {HELP.map((chapter) => (
            <li key={chapter.title}>
              <h3>{chapter.title}</h3><p>{chapter.lead}</p>
              <ol>{chapter.steps.map((step) => <li key={step}>{step}</li>)}</ol>
              {chapter.notes.map(([title, text]) => <p className="helper" key={title}><strong>{title}：</strong>{text}</p>)}
            </li>
          ))}
        </ol>
      </dialog>
    </div>
  );
}
