package de.melec.woelkchen;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** Every half hour: fresh widget, and a safety net for the alert alarm. */
public class RefreshJob extends JobService {
    @Override
    public boolean onStartJob(JobParameters jp) {
        new Thread(() -> {
            try {
                Prefs p = new Prefs(this);
                if (Alerts.on(p)) {
                    Alerts.next(this, p);
                    if (System.currentTimeMillis() - p.raw().getLong("checkedAt", 0) > 18 * 60_000L) Alerts.check(this);
                }
                WeatherWidget.update(this, 20 * 60_000L);
            } finally {
                jobFinished(jp, false);
            }
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters jp) {
        return true;
    }
}
