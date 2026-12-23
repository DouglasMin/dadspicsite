import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { Home } from '@/pages/Home';
import { Gallery } from '@/pages/Gallery';
import { ArtworkDetail } from '@/pages/ArtworkDetail';
import { Exhibitions } from '@/pages/Exhibitions';
import { ExhibitionDetail } from '@/pages/ExhibitionDetail';
import { Catalogs } from '@/pages/Catalogs';
import { CatalogDetail } from '@/pages/CatalogDetail';
import { News } from '@/pages/News';
import { Contact } from '@/pages/Contact';
import { Login } from '@/pages/Login';
import { Admin } from '@/pages/Admin';
import { ArtworkManagement } from '@/pages/ArtworkManagement';
import { ExhibitionManagement } from '@/pages/ExhibitionManagement';
import { CatalogManagement } from '@/pages/CatalogManagement';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="gallery" element={<Gallery />} />
          <Route path="artwork/:id" element={<ArtworkDetail />} />
          <Route path="exhibitions" element={<Exhibitions />} />
          <Route path="exhibitions/:id" element={<ExhibitionDetail />} />
          <Route path="catalogs" element={<Catalogs />} />
          <Route path="catalogs/:id" element={<CatalogDetail />} />
          <Route path="news" element={<News />} />
          <Route path="contact" element={<Contact />} />
        </Route>
        {/* Auth routes without Layout */}
        <Route path="login" element={<Login />} />
        <Route path="admin" element={<Admin />} />
        <Route path="admin/artworks" element={<ArtworkManagement />} />
        <Route path="admin/exhibitions" element={<ExhibitionManagement />} />
        <Route path="admin/catalogs" element={<CatalogManagement />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;