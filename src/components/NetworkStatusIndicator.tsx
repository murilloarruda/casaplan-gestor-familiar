import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/use-toast";
import { WifiOff, Wifi } from "lucide-react";

export function NetworkStatusIndicator() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const { toast } = useToast();

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      toast({
        title: "Conexão Restabelecida",
        description: "Você está online novamente. Sincronizando dados pendentes...",
        duration: 4000,
        className: "bg-green-600 text-white border-none",
      });
    };

    const handleOffline = () => {
      setIsOnline(false);
      toast({
        title: "Você está Offline",
        description: "Modo offline ativado. Alterações serão salvas localmente e sincronizadas quando houver conexão.",
        duration: 6000,
        variant: "destructive",
      });
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    // Initial check just in case app starts offline
    if (!navigator.onLine) {
      handleOffline();
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [toast]);

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full bg-destructive/90 px-4 py-2 text-sm font-medium text-destructive-foreground shadow-lg backdrop-blur-sm animate-in slide-in-from-bottom-5">
      <WifiOff className="h-4 w-4" />
      <span>Modo Offline Ativo</span>
    </div>
  );
}
