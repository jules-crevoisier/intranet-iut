"use client";

import { useRouter } from "next/navigation";
import { Component, startTransition, type ReactNode } from "react";
import { Button } from "@/ui/Button";
import { Card } from "@/ui/Card";

interface Props {
  title: string;
  children: ReactNode;
}

interface State {
  failed: boolean;
}

class Boundary extends Component<Props & { onRetry: () => void }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Card title={this.props.title}>
        <div role="alert" className="flex flex-col items-start gap-3">
          <p>Impossible de charger ce bloc. Les autres blocs de la page restent utilisables.</p>
          <Button
            variant="secondary"
            onPress={() => {
              this.props.onRetry();
              this.setState({ failed: false });
            }}
          >
            Réessayer
          </Button>
        </div>
      </Card>
    );
  }
}

/** Isole un bloc du tableau de bord : en cas d'échec, le bloc propose « Réessayer » et les autres continuent. */
export function BlockBoundary({ title, children }: Props) {
  const router = useRouter();
  return (
    <Boundary title={title} onRetry={() => startTransition(() => router.refresh())}>
      {children}
    </Boundary>
  );
}
