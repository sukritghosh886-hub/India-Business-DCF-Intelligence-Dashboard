/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppProvider, useApp } from './context/AppContext.tsx';
import { WorkspaceShell } from './components/WorkspaceShell.tsx';
import { ToastContainer } from './components/ToastContainer.tsx';
import { DashboardView } from './views/DashboardView.tsx';
import { CompaniesView } from './views/CompaniesView.tsx';
import { DCFView } from './views/DCFView.tsx';
import { DiscountsView } from './views/DiscountsView.tsx';
import { TradeView } from './views/TradeView.tsx';
import { SimulatorView } from './views/SimulatorView.tsx';
import { AnalystView } from './views/AnalystView.tsx';
import { DataManagerView } from './views/DataManagerView.tsx';
import { ReportsView } from './views/ReportsView.tsx';

function ModuleRouter() {
  const { activeModule } = useApp();

  switch (activeModule) {
    case 'dashboard':
      return <DashboardView />;
    case 'companies':
      return <CompaniesView />;
    case 'dcf':
      return <DCFView />;
    case 'discounts':
      return <DiscountsView />;
    case 'trade':
      return <TradeView />;
    case 'simulator':
      return <SimulatorView />;
    case 'analyst':
      return <AnalystView />;
    case 'data':
      return <DataManagerView />;
    case 'reports':
      return <ReportsView />;
    default:
      return <DashboardView />;
  }
}

export default function App() {
  return (
    <AppProvider>
      <WorkspaceShell>
        <ModuleRouter />
      </WorkspaceShell>
      <ToastContainer />
    </AppProvider>
  );
}
