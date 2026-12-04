import { useEffect, lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { TaskProvider } from "@/contexts/TaskContext";
import { NotificationProvider } from "@/contexts/NotificationContext";
import { PremiumProvider } from "@/contexts/PremiumContext";
import { EntitlementProvider } from "@/contexts/EntitlementContext";
import { UpgradeGateProvider } from "@/components/premium/UpgradeGate";
import { FocusProvider } from "@/contexts/FocusContext";
import AnalyticsProvider from "@/contexts/AnalyticsContext";
import LegalGate from "@/components/legal/LegalGate";
import { initializeServiceWorkerHandler } from "@/lib/serviceWorkerHandler";
import { WorkspaceProvider } from "@/providers/WorkspaceProvider";
import ProtectedRoute from "@/components/ProtectedRoute";
import LoadingPage from "@/components/LoadingPage";
import { whenIdle } from "@/lib/idle";
import { ALL_STEPS } from "@/lib/onboarding";
const Auth = lazy(() => import("./pages/Auth"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Tasks = lazy(() => import("./pages/Tasks"));
const Analytics = lazy(() => import("./pages/Analytics"));
const Groups = lazy(() => import("./pages/Groups"));
const GroupDetail = lazy(() => import("./pages/GroupDetail"));
const Settings = lazy(() => import("./pages/Settings"));
const Notifications = lazy(() => import("./pages/Notifications"));
const Clock = lazy(() => import("./pages/Clock"));
const AdminUsers = lazy(() => import("./pages/AdminUsers"));
const Notes = lazy(() => import("./pages/Notes"));
const Milestones = lazy(() => import("./pages/Milestones"));
const CalendarPage = lazy(() => import("./pages/Calendar"));
const CalendarSettingsPage = lazy(() => import("./pages/CalendarSettings"));
const OnboardingScreen = lazy(() => import("./components/onboarding/OnboardingScreens"));
import NotFound from "./pages/NotFound";
const ProjectListPage = lazy(() => import("./pages/ProjectListPage"));
const ProjectDetailsPage = lazy(() => import("./pages/ProjectDetailsPage").then((m) => ({ default: m.ProjectDetailsPage })));
const TeamTaskListPage = lazy(() => import("./pages/TeamTaskListPage"));
const TaskDetailsPage = lazy(() => import("./pages/TaskDetailsPage").then((m) => ({ default: m.TaskDetailsPage })));
const WorkspaceSettingsPage = lazy(() => import("./pages/WorkspaceSettingsPage"));
const WorkspaceDashboardPage = lazy(() => import("./pages/WorkspaceDashboardPage"));
const WorkspaceNotifications = lazy(() => import("./modules/notifications/WorkspaceNotifications").then((m) => ({ default: m.WorkspaceNotifications })));
const WorkspaceInvitations = lazy(() => import("./modules/notifications/WorkspaceInvitations").then((m) => ({ default: m.WorkspaceInvitations })));
const OrgsHome = lazy(() => import("./components/orgs/OrgsHome"));
const OrgsEntry = lazy(() => import("./components/orgs/OrgsEntry"));
const OrgShell = lazy(() => import("./components/orgs/OrgShell"));
const AcceptInvitePage = lazy(() => import("./components/orgs/AcceptInvitePage"));
const OrgProBuyPage = lazy(() => import("./components/orgs/OrgProBuyPage"));
const MyWork = lazy(() => import("./components/orgs/MyWork"));
import { AnimatePresence } from "framer-motion";

const queryClient = new QueryClient();

// Wrapper component to handle location-based visibility
const AppContent = () => {
  const location = useLocation();
  return (
    <>
      
      <Suspense fallback={<LoadingPage />}>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route path="/auth" element={<Auth />} />
          {ALL_STEPS.map((stepId) => (
            <Route
              key={stepId}
              path={`/onboard/${stepId}`}
              element={
                <ProtectedRoute onboarding>
                  <OnboardingScreen step={stepId} />
                </ProtectedRoute>
              }
            />
          ))}
          <Route path="/onboard/*" element={<Navigate to="/onboard/welcome" replace />} />
          <Route path="/dashboard" element={
            <ProtectedRoute><Dashboard /></ProtectedRoute>
          } />
          <Route path="/tasks" element={
            <ProtectedRoute><Tasks /></ProtectedRoute>
          } />
          <Route path="/analytics" element={
            <ProtectedRoute><Analytics /></ProtectedRoute>
          } />
          <Route path="/groups" element={
            <ProtectedRoute><Groups /></ProtectedRoute>
          } />
          <Route path="/groups/:groupId" element={
            <ProtectedRoute><GroupDetail /></ProtectedRoute>
          } />
          <Route path="/notifications" element={
            <ProtectedRoute><Notifications /></ProtectedRoute>
          } />
          <Route path="/settings" element={
            <ProtectedRoute><Settings /></ProtectedRoute>
          } />
          <Route path="/clock" element={
            <ProtectedRoute><Clock /></ProtectedRoute>
          } />
          <Route path="/admin" element={
            <ProtectedRoute><AdminUsers /></ProtectedRoute>
          } />
          <Route path="/notes" element={
            <ProtectedRoute><Notes /></ProtectedRoute>
          } />
          <Route path="/notes/:noteId" element={
            <ProtectedRoute><Notes /></ProtectedRoute>
          } />
          <Route path="/calendar" element={
            <ProtectedRoute><CalendarPage /></ProtectedRoute>
          } />
          <Route path="/calendar/settings/:ownerUid/:calendarId" element={
            <ProtectedRoute><CalendarSettingsPage /></ProtectedRoute>
          } />
          <Route path="/milestones" element={
            <ProtectedRoute><Milestones /></ProtectedRoute>
          } />
          <Route path="/milestones/:id" element={
            <Navigate to="/milestones" replace />
          } />
          {/* Opens your first organization. With none, it shows the list where you can create or join one. */}
          <Route path="/orgs" element={
            <ProtectedRoute><OrgsEntry /></ProtectedRoute>
          } />
          {/* Static path: the list of your organizations, with create, join and invitations. */}
          <Route path="/orgs/all" element={
            <ProtectedRoute><OrgsHome /></ProtectedRoute>
          } />
          {/* Static path, so it wins over /orgs/:orgId/*. Not protected: a signed-out person sees a sign-in prompt and the token is kept. */}
          <Route path="/orgs/invite" element={<AcceptInvitePage />} />
          {/* Static path: the organization is created first, then the Org Pro payment starts for it. */}
          <Route path="/orgs/buy" element={
            <ProtectedRoute><OrgProBuyPage /></ProtectedRoute>
          } />
          <Route path="/orgs/:orgId/*" element={
            <ProtectedRoute><OrgShell /></ProtectedRoute>
          } />
          <Route path="/my-work" element={
            <ProtectedRoute><MyWork /></ProtectedRoute>
          } />
          <Route path="/projects" element={
            <ProtectedRoute><ProjectListPage /></ProtectedRoute>
          } />
          <Route path="/projects/:id" element={
            <ProtectedRoute><ProjectDetailsPage /></ProtectedRoute>
          } />
          <Route path="/team-tasks" element={
            <ProtectedRoute><TeamTaskListPage /></ProtectedRoute>
          } />
          <Route path="/team-tasks/:id" element={
            <ProtectedRoute><TaskDetailsPage /></ProtectedRoute>
          } />
          <Route path="/workspace-settings" element={
            <ProtectedRoute><WorkspaceSettingsPage /></ProtectedRoute>
          } />
          <Route path="/workspace/dashboard" element={
            <ProtectedRoute><WorkspaceDashboardPage /></ProtectedRoute>
          } />
          <Route path="/reminders" element={
            <ProtectedRoute><WorkspaceNotifications /></ProtectedRoute>
          } />
          <Route path="/invitations" element={
            <ProtectedRoute><WorkspaceInvitations /></ProtectedRoute>
          } />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AnimatePresence>
      </Suspense>
    </>
  );
};

/** Third-party push SDK: only needed inside the signed-in app, so it is loaded here (idle), not on every page. */
const loadOneSignal = () => {
  if (document.getElementById('onesignal-sdk')) return;
  whenIdle(() => {
    const s = document.createElement('script');
    s.id = 'onesignal-sdk';
    s.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
    s.defer = true;
    document.head.appendChild(s);
  }, 6000);
};

const AppShell = () => {
  // Service worker + push handling belong to the app area, not the public pages.
  useEffect(() => {
    initializeServiceWorkerHandler();
    loadOneSignal();
  }, []);

  // "user": framer-motion skips movement (not fades) for people who asked the system to reduce motion.
  return (
    <MotionConfig reducedMotion="user">
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <LegalGate>
        <WorkspaceProvider>
          <EntitlementProvider>
          <PremiumProvider>
            <NotificationProvider>
              <TaskProvider>
                <AnalyticsProvider>
                  <TooltipProvider>
                    <UpgradeGateProvider>
                      <Toaster />
                      <Sonner />
                      <FocusProvider>
                        <AppContent />
                      </FocusProvider>
                    </UpgradeGateProvider>
                  </TooltipProvider>
                </AnalyticsProvider>
              </TaskProvider>
            </NotificationProvider>
          </PremiumProvider>
          </EntitlementProvider>
        </WorkspaceProvider>
        </LegalGate>
      </AuthProvider>
    </QueryClientProvider>
    </MotionConfig>
  );
};

export default AppShell;
