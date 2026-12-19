package com.fintrack.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ArthaAppIcon")
public class ArthaAppIconPlugin extends Plugin {
    private static final String ALIAS_ARU = "com.fintrack.app.ArthaAruAlias";
    private static final String ALIAS_TARA = "com.fintrack.app.ArthaTaraAlias";
    private static final String ALIAS_COUPLE = "com.fintrack.app.ArthaCoupleAlias";

    private static final String[] ALL_ALIASES = new String[] {
        ALIAS_ARU,
        ALIAS_TARA,
        ALIAS_COUPLE
    };

    private String resolveTargetAlias(String persona) {
        if ("solo_her".equals(persona)) {
            return ALIAS_TARA;
        }
        if ("couple".equals(persona)) {
            return ALIAS_COUPLE;
        }
        return ALIAS_ARU;
    }

    private boolean isAliasEffectivelyEnabled(PackageManager pm, String pkg, String alias) {
        int state = pm.getComponentEnabledSetting(new ComponentName(pkg, alias));
        if (state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT) {
            return ALIAS_ARU.equals(alias);
        }
        return state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
    }

    @PluginMethod
    public void setPersonaIcon(PluginCall call) {
        String persona = call.getString("persona", "solo_him");
        String targetAlias = resolveTargetAlias(persona);
        Context context = getContext();
        if (context == null) {
            call.reject("Android context unavailable");
            return;
        }

        PackageManager pm = context.getPackageManager();
        String pkg = context.getPackageName();

        try {
            boolean alreadySynced = isAliasEffectivelyEnabled(pm, pkg, targetAlias);
            if (alreadySynced) {
                for (String alias : ALL_ALIASES) {
                    if (!alias.equals(targetAlias) && isAliasEffectivelyEnabled(pm, pkg, alias)) {
                        alreadySynced = false;
                        break;
                    }
                }
            }

            if (alreadySynced) {
                JSObject res = new JSObject();
                res.put("ok", true);
                res.put("changed", false);
                res.put("persona", persona);
                res.put("alias", targetAlias);
                call.resolve(res);
                return;
            }

            // Enable target alias FIRST so there are never zero active launcher entries.
            pm.setComponentEnabledSetting(
                new ComponentName(pkg, targetAlias),
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                PackageManager.DONT_KILL_APP
            );

            for (String alias : ALL_ALIASES) {
                if (!alias.equals(targetAlias)) {
                    pm.setComponentEnabledSetting(
                        new ComponentName(pkg, alias),
                        PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                        PackageManager.DONT_KILL_APP
                    );
                }
            }

            JSObject res = new JSObject();
            res.put("ok", true);
            res.put("changed", true);
            res.put("persona", persona);
            res.put("alias", targetAlias);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Failed to switch launcher icon: " + e.getMessage(), e);
        }
    }
}
