import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom';
import Orders from './pages/Orders';
import QuickReplies from './pages/QuickReplies';

function NavBar() {
  const shopName = import.meta.env.VITE_SHOP_NAME || 'KhmerShop';

  return (
    <>
      {/* Top header */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-20">
        <div className="px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl">🛒</span>
            <span className="font-bold text-gray-900 text-sm">{shopName}</span>
          </div>
          <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">
            ● Live
          </span>
        </div>

        {/* Tab navigation */}
        <nav className="flex border-t border-gray-100">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex-1 text-center py-3 text-sm font-medium border-b-2 transition-colors
              ${isActive
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
              }`
            }
          >
            Orders
          </NavLink>
          <NavLink
            to="/replies"
            className={({ isActive }) =>
              `flex-1 text-center py-3 text-sm font-medium border-b-2 transition-colors
              ${isActive
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
              }`
            }
          >
            Quick Replies
          </NavLink>
        </nav>
      </header>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="max-w-md mx-auto min-h-screen bg-gray-50">
        <NavBar />
        <Routes>
          <Route path="/" element={<Orders />} />
          <Route path="/replies" element={<QuickReplies />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
