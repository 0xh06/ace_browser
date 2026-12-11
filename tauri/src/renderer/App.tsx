import React, { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import './styles/main.css';

interface Tab {
    id: string;
    title: string;
    url: string;
    isActive: boolean;
}

interface Bookmark {
    id: string;
    title: string;
    url: string;
    folder?: string;
}

function App() {
    const [tabs, setTabs] = useState<Tab[]>([]);
    const [activeTabId, setActiveTabId] = useState<string>('');
    const [currentUrl, setCurrentUrl] = useState('');
    const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
    const [theme, setTheme] = useState<'light' | 'dark'>('light');

    // Initialiser l'application
    useEffect(() => {
        const init = async () => {
            // Charger les paramètres
            const loadedTheme = await invoke<string>('get_setting', { key: 'theme' });
            if (loadedTheme) {
                setTheme(loadedTheme as 'light' | 'dark');
            }

            // Charger les bookmarks
            const loadedBookmarks = await invoke<Bookmark[]>('get_bookmarks');
            setBookmarks(loadedBookmarks);

            // Créer une nouvelle fenêtre/tab au démarrage
            await createNewTab('browser://newtab');
        };

        init();
    }, []);

    // Appliquer le thème
    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        invoke('set_setting', { key: 'theme', value: theme }).catch(() => {});
    }, [theme]);

    // Créer un nouvel onglet
    const createNewTab = async (url: string = 'browser://newtab') => {
        const id = crypto.randomUUID();
        const newTab: Tab = {
            id,
            title: 'Nouvel onglet',
            url,
            isActive: true
        };

        setTabs(prev => prev.map(t => ({ ...t, isActive: false })).concat(newTab));
        setActiveTabId(id);
        setCurrentUrl(url);

        // Créer le WebviewWindow correspondant (sera géré par le backend Rust)
        await invoke('create_tab', { tabId: id, url }).catch(console.error);
    };

    // Naviguer vers une URL
    const navigate = async () => {
        if (!activeTabId) return;

        const url = currentUrl.trim();
        if (url && isValidUrl(url)) {
            setCurrentUrl(url);
            await invoke('navigate_tab', { tabId: activeTabId, url }).catch(console.error);
        }
    };

    // Valider l'URL (sécurité SSRF)
    const isValidUrl = (url: string): boolean => {
        try {
            const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
            const hostname = parsed.hostname.toLowerCase();

            // Blocage des hôtes internes (règles de sécurité)
            const blockedHosts = ['localhost', '127.0.0.1', '0.0.0.0', 'internal', 'local'];
            for (const host of blockedHosts) {
                if (hostname === host || hostname.endsWith(`.${host}`)) {
                    return false;
                }
            }

            return ['http:', 'https:'].includes(parsed.protocol);
        } catch {
            return false;
        }
    };

    // Gérer la touche Entrée
    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            navigate();
        }
    };

    // Fermer un onglet
    const closeTab = async (tabId: string) => {
        if (tabs.length <= 1) return;

        setTabs(prev => prev.filter(t => t.id !== tabId));
        await invoke('close_tab', { tabId }).catch(console.error);
    };

    // Basculer le thème
    const toggleTheme = () => {
        setTheme(prev => prev === 'light' ? 'dark' : 'light');
    };

    // Ouvrir l'URL externe
    const openExternalUrl = async (url: string) => {
        const parsedUrl = url.startsWith('http') ? url : `https://${url}`;
        await invoke('open_external_url', { url: parsedUrl }).catch(console.error);
    };

    const activeTab = tabs.find(t => t.id === activeTabId);

    return (
        <div className="app">
            {/* Navigation principale */}
            <nav>
                <div className="logo">ACE Browser</div>

                <div className="tab-group">
                    {tabs.map(tab => (
                        <button
                            key={tab.id}
                            className={`tab ${tab.isActive ? 'active' : ''}`}
                            onClick={() => {
                                setTabs(prev => prev.map(t => ({ ...t, isActive: t.id === tab.id })));
                                setActiveTabId(tab.id);
                                setCurrentUrl(tab.url);
                            }}
                        >
                            {tab.title || 'Nouvel onglet'}
                            {tabs.length > 1 && (
                                <span onClick={(e) => {
                                    e.stopPropagation();
                                    closeTab(tab.id);
                                }}>
                                    ×
                                </span>
                            )}
                        </button>
                    ))}

                    <button className="tab" onClick={() => createNewTab()}>
                        +
                    </button>
                </div>
            </nav>

            {/* Barre d'adresse */}
            <div className="address-bar">
                <input
                    type="text"
                    value={currentUrl}
                    onChange={(e) => setCurrentUrl(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Tapez une URL ou une recherche..."
                />
                <button onClick={navigate}>Aller</button>
                <button onClick={toggleTheme}>
                    {theme === 'light' ? '🌙' : '☀️'}
                </button>
                <button onClick={() => openExternalUrl(currentUrl)}>🌐</button>
            </div>

            {/* Barre de signets */}
            {bookmarks.length > 0 && (
                <div className="bookmarks-toolbar">
                    {bookmarks.slice(0, 10).map(bm => (
                        <span
                            key={bm.id}
                            className="bookmark-item"
                            onClick={() => setCurrentUrl(bm.url)}
                        >
                            {bm.title}
                        </span>
                    ))}
                </div>
            )}

            {/* Contenu de l'onglet actif */}
            <main>
                {activeTab ? (
                    <div className="tab-content">
                        {/*
                         * Dans une implémentation complète, ici serait chargé
                         * le contenu de l'onglet via WebviewWindow
                         * Pour Tauri 2, on utilise HtmlElement ou iframe avec allow="webview"
                         */}
                        <iframe
                            src={activeTab.url}
                            style={{ width: '100%', height: 'calc(100vh - 160px)', border: 'none' }}
                            sandbox="allow-scripts allow-same-origin allow-forms"
                        />
                    </div>
                ) : (
                    <div className="welcome">
                        <h1>Bienvenue dans ACE Browser</h1>
                        <p>Votre navigateur moderne basé sur Tauri 2</p>

                        <div className="quick-actions">
                            <div className="quick-card">
                                <h3>📌 Nouveaux signets</h3>
                                <p>Gérez vos favoris localement</p>
                            </div>
                            <div className="quick-card">
                                <h3>📚 Historique</h3>
                                <p>Consultez votre navigation</p>
                            </div>
                            <div className="quick-card">
                                <h3>🔒 Confidentialité</h3>
                                <p>Navigation privée disponible</p>
                            </div>
                            <div className="quick-card">
                                <h3>⚙️ Paramètres</h3>
                                <p>Personnalisez votre expérience</p>
                            </div>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}

export default App;