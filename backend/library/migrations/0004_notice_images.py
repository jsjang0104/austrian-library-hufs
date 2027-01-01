from django.db import migrations, models


def create_notice_image_table_if_missing(apps, schema_editor):
    # The original notice image table and its attachments may already exist.
    image = apps.get_model("library", "NoticeImage")
    if image._meta.db_table not in schema_editor.connection.introspection.table_names():
        schema_editor.create_model(image)


class Migration(migrations.Migration):
    dependencies = [("library", "0003_notice_display")]

    operations = [
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.CreateModel(
                    name="NoticeImage",
                    fields=[
                        (
                            "id",
                            models.BigAutoField(
                                auto_created=True,
                                primary_key=True,
                                serialize=False,
                                verbose_name="ID",
                            ),
                        ),
                        ("image", models.ImageField(upload_to="notice_images/", verbose_name="이미지")),
                        ("order", models.PositiveSmallIntegerField(default=0, verbose_name="순서")),
                        (
                            "notice",
                            models.ForeignKey(
                                on_delete=models.CASCADE,
                                related_name="images",
                                to="library.notice",
                                verbose_name="공지사항",
                            ),
                        ),
                    ],
                    options={
                        "verbose_name": "공지 이미지",
                        "verbose_name_plural": "공지 이미지 목록",
                        "db_table": "NOTICE_IMAGE",
                        "ordering": ["order"],
                    },
                ),
            ],
        ),
        migrations.RunPython(create_notice_image_table_if_missing, migrations.RunPython.noop),
    ]
