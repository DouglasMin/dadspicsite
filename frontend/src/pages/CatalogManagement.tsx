import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, BookOpen, Edit, Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CatalogFormDialog } from '@/components/CatalogFormDialog';
import { useAuthGuard } from '@/hooks/useAuthGuard';
import { api, type Catalog } from '@/lib/api';
import { getIdToken } from '@/lib/auth';

export function CatalogManagement() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useAuthGuard();
  const [catalogs, setCatalogs] = useState<Catalog[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  // null: 닫힘, 'new': 새 도록, Catalog: 수정
  const [editing, setEditing] = useState<Catalog | 'new' | null>(null);

  const loadCatalogs = async () => {
    try {
      const data = await api.getCatalogs();
      setCatalogs([...data].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setLoadFailed(false);
    } catch (error) {
      console.error('도록 목록 로딩 실패:', error);
      setLoadFailed(true);
    } finally {
      setDataLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) loadCatalogs();
  }, [isAuthenticated]);

  const handleDelete = async (catalog: Catalog) => {
    if (!confirm(`'${catalog.title}' 도록을 삭제하시겠습니까?`)) return;

    try {
      const token = await getIdToken();
      if (!token) return;
      api.setToken(token);
      await api.deleteCatalog(catalog.id);
      await loadCatalogs();
    } catch (error) {
      console.error('도록 삭제 실패:', error);
      alert('도록 삭제에 실패했습니다.');
    }
  };

  if (isLoading || (isAuthenticated && dataLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-12 w-12 animate-spin text-primary" aria-label="불러오는 중" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return null; // useAuthGuard가 리다이렉트 처리
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-2 sm:gap-4">
            <Button variant="ghost" size="sm" onClick={() => navigate('/admin')}>
              <ArrowLeft className="h-4 w-4 sm:mr-2" />
              <span className="sr-only sm:not-sr-only">대시보드로</span>
            </Button>
            <h1 className="text-xl font-bold">도록 관리</h1>
          </div>
          <Button onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4 mr-2" />
            새 도록 추가
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <Card>
          <CardHeader>
            <CardTitle>도록 목록</CardTitle>
            <CardDescription>등록된 도록 {catalogs.length}개</CardDescription>
          </CardHeader>
          <CardContent>
            {catalogs.length === 0 ? (
              <div className="text-center py-12">
                <BookOpen className="h-16 w-16 text-muted-foreground mx-auto mb-4 opacity-50" />
                <p className="text-lg text-muted-foreground mb-2">
                  {loadFailed ? '도록 목록을 불러오지 못했습니다' : '등록된 도록이 없습니다'}
                </p>
                <p className="text-sm text-muted-foreground">
                  {loadFailed ? '페이지를 새로고침해주세요' : '첫 번째 도록을 추가해보세요'}
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>표지</TableHead>
                    <TableHead>도록 제목</TableHead>
                    <TableHead>수록</TableHead>
                    <TableHead className="text-right">작업</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {catalogs.map((catalog) => {
                    const coverUrl = catalog.coverUrl || catalog.entries[0]?.imageUrl;
                    return (
                      <TableRow key={catalog.id}>
                        <TableCell>
                          {coverUrl ? (
                            <img src={coverUrl} alt="" className="w-12 h-16 object-cover rounded" />
                          ) : (
                            <div className="w-12 h-16 bg-muted rounded flex items-center justify-center">
                              <BookOpen className="h-6 w-6 text-muted-foreground" />
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="font-medium">{catalog.title}</TableCell>
                        <TableCell>{catalog.entries.length}점</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button variant="outline" size="sm" onClick={() => setEditing(catalog)} aria-label={`${catalog.title} 수정`}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => handleDelete(catalog)} aria-label={`${catalog.title} 삭제`}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </main>

      {editing && (
        <CatalogFormDialog
          catalog={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            await loadCatalogs();
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
