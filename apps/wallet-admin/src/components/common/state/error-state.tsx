import { CircleAlert } from "lucide-react";

export function ErrorState({ title, message }: { title: string; message: string }) {
  return (
    <section className="panel" role="alert">
      <h2>
        <CircleAlert className="text-danger" />
        {title}
      </h2>
      <p className="mt-2">{message}</p>
    </section>
  );
}
