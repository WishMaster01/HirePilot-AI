import React from "react";
import { useEffect } from "react";
import { useDispatch } from "react-redux";
import { setUserData } from "./redux/userSlice";
import AppRoutes from "./routes/AppRoutes";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { NotificationProvider } from "./context/NotificationContext";
import api from "./services/api";
import AppErrorBoundary from "./components/AppErrorBoundary";

function App() {
  const dispatch = useDispatch();
  useEffect(() => {
    const getUser = async () => {
      try {
        const result = await api.get("/api/user/current-user");
        dispatch(setUserData(result.data));
      } catch {
        dispatch(setUserData(null));
      }
    };
    getUser();
  }, [dispatch]);
  return (
    <AuthProvider>
      <ThemeProvider>
        <NotificationProvider>
          <AppErrorBoundary>
            <AppRoutes />
          </AppErrorBoundary>
        </NotificationProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}

export default App;
