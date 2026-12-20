import Header from "@/components/common/layout/header";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="grid min-h-[calc(100svh-56px)] place-items-center px-4 py-8 sm:pb-24">
        <div className="panel w-full max-w-[432px] p-6 sm:p-8">{children}</div>
      </main>
    </>
  );
}
