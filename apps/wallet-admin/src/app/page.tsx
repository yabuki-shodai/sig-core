import { Suspense } from "react";
import { Layers, FlaskConical, RefreshCw } from "lucide-react";
import { getWallet } from "@/handlers/wallet/get-handler";
import Dashboard from "@/components/wallet/dashboard";

async function Content() {
  return <Dashboard initial={await getWallet()} />;
}

export default function Home() {
  return (
    <>
      <header>
        <div className="wrap row">
          <strong className="brand">
            <Layers size={29} color="#315ae8" strokeWidth={2.6} />
            SigCore
          </strong>
          <span className="network">
            <FlaskConical size={16} />
            Bitcoin Testnet
          </span>
        </div>
      </header>
      <main className="wrap">
        <div className="row title">
          <h1>ウォレット管理</h1>
          <form action="/">
            <button>
              <RefreshCw size={15} />
              再読み込み
            </button>
          </form>
        </div>
        <Suspense fallback={<p role="status">登録情報を確認中…</p>}>
          <Content />
        </Suspense>
      </main>
    </>
  );
}
